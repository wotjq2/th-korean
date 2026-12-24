// 크롬 '실시간 자막'(Live Caption)을 한국어로 덮기.
// 크롬은 탭에서 나는 소리를 이 PC 안에서 글자로 바꿔 '실시간 자막' 창에 띄운다(설정 → 접근성 → 실시간 자막.
// 2026-11-01 이 PC: 태국어 등 17개 언어). 그 창은 웹페이지가 아니라 크롬 화면이라 확장은 못 읽고, 이 도우미가
// UI Automation 으로 읽는다: Chrome_WidgetWin_1 창 안의 Document(CaptionBubbleLabel), 그 아래 줄마다
// Text(AXVirtualView). 태국어는 낱말마다 띄어 온다(ก็ คือ ต้อง ยอม …).
// 다 쓴 줄(맨 아래가 아닌 줄)은 바로, 아직 쓰는 맨 아래 줄은 0.7초 멈추면 옮기고(engine 'caption' — 용어집 먼저,
// 없으면 구글), 자막 글자 자리를 한국어로 덮는다(클릭은 그대로 통과). 줄마다 한 번만 물어 저장해 둔다.
// 페이스북·틱톡처럼 자막 파일이 없는 영상도 크롬에서 소리가 나면 된다.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Windows.Automation;
using System.Windows.Forms;

static class LiveCaption
{
    public static bool On = true;
    static Engine engine;
    static CaptionCover cover;
    static AutomationElement label;
    static readonly object lk = new object();
    static readonly Dictionary<string, string> done = new Dictionary<string, string>(); // 줄 → 한국어('' = 못 옮김)
    static readonly HashSet<string> asking = new HashSet<string>();
    static string tail = "";
    static DateTime tailSince = DateTime.MinValue;
    static bool seen;
    static readonly Regex HangulKo = new Regex("[가-힣]");
    static readonly Regex NoMatch = new Regex("(?!)");
    // 내 언어 글자(한국어면 한글 — 예전 그대로).
    static Regex MyLetters { get { return MyLang.Ko ? HangulKo : (MyLang.Script ?? NoMatch); } }
    // 이 글자가 있으면 내 말이다. 로마자 언어와 다른 언어도 같은 글자를 쓰는 언어(일본어·중국어 …)는 글자로 못 가르니 늘 '아니다' —
    // 모두 엔진에 묻고, 그대로 온 줄뿐이면 내 말 영상으로 본다(아래 Tick).
    static Regex Hangul { get { return MyLang.Unsure ? NoMatch : MyLetters; } }
    static readonly Regex ForeignKo = new Regex("[฀-๿A-Za-z぀-ヿ一-鿿]");
    static readonly Regex AnyLetter = new Regex("\\p{L}");
    // 내 글자가 아닌 글자가 섞였나(한국어는 예전 그대로).
    static bool HasOther(string s) { return MyLang.Ko ? ForeignKo.IsMatch(s) : AnyLetter.IsMatch(MyLetters.Replace(s, "")); }
    static readonly Regex ThaiGap = new Regex("([฀-๿])\\s+(?=[฀-๿])");
    static readonly Regex ThaiRun = new Regex("[฀-๿][฀-๿\\s]*");
    // 크롬 '실시간 번역' 이 덜 들린 말에 붙이는 괄호 설명 — '(문장이 불완전합니다).', '(아마도 … 것 같습니다)',
    // '(나머지 텍스트는 …)' 가 영상 위에 그대로 떴다(2026-11-02·03). 설명에 드는 낱말은 config.json helper.liveTranslate.notes.
    // 크롬이 줄을 바꿔 두 줄에 걸친 괄호도, 아직 받아 적는 마지막 줄의 닫히지 않은 괄호도 지운다.
    static Regex notes;
    static DateTime notesAt = DateTime.MinValue;

    public static string StripNotes(string text)
    {
        if (notes == null || (DateTime.Now - notesAt).TotalSeconds > 60)
        {
            List<string> w = new List<string>();
            foreach (string s in RemoteConfig.CaptionNoteWords()) w.Add(Regex.Escape(s));
            string any = "(?:" + string.Join("|", w.ToArray()) + ")";
            notes = new Regex("\\s*[(（](?:[^()（）]*" + any + "[^()（）]*[)）]\\.?|[^()（）\\n]*" + any + "[^()（）\\n]*$)", RegexOptions.IgnoreCase);
            notesAt = DateTime.Now;
        }
        return notes.Replace(text, "");
    }

    // UI 스레드에서 부른다(덮개 창을 그 스레드에 만든다).
    public static void Start(Engine e)
    {
        engine = e;
        cover = new CaptionCover();
        IntPtr force = cover.Handle;
        new Thread(Loop) { IsBackground = true }.Start();
        new Thread(Serve) { IsBackground = true }.Start();
    }

    // ---- 확장에 내주기 ----
    // 사용자(2026-11-01, 페이스북 릴스): 크롬 자막 창 대신 유튜브처럼 영상 위에 자막으로. 크롬 확장은 이 도우미에게
    // 먼저 말을 걸 수 없어서(네이티브 메시징은 확장이 부를 때만), 이 PC 안에서만 열리는 통로(127.0.0.1:38291)에
    // 지금 한국어 자막을 놓아 두고, 영상이 재생 중인 탭의 확장이 0.7초마다 가져가 그 영상 위에 띄운다.
    // 확장이 가져가는 동안에는 크롬 자막 창을 화면 밖으로 치운다(Tuck). 내주는 것은 자막 글자뿐이다(명령은 받지 않는다).
    // 확장은 자막을 꺼 두었거나 자기 자막(자막 파일)을 띄우는 영상에서도 묻는다 — 그때도 크롬 자막 창은 치워 둔다.
    public const int Port = 38291;
    static string latest = "";
    static DateTime latestAt = DateTime.Now;
    static DateTime lastPolled = DateTime.MinValue;
    static DateTime koreanAt = DateTime.MinValue; // 크롬이 받아 적은 말이 한국어라 비워 둔 마지막 때

    static void Publish(string text)
    {
        lock (lk)
        {
            if (text == latest) return;
            latest = text;
            latestAt = DateTime.Now;
        }
    }

    static void Serve()
    {
        System.Net.Sockets.TcpListener l;
        try
        {
            l = new System.Net.Sockets.TcpListener(System.Net.IPAddress.Loopback, Port);
            l.Start();
        }
        catch (Exception e) { Log.Write("실시간 자막: 확장에 내줄 통로를 못 열었습니다 — " + e.Message); return; }
        while (true)
        {
            System.Net.Sockets.TcpClient c;
            try { c = l.AcceptTcpClient(); }
            catch (Exception) { Thread.Sleep(50); continue; }
            // 연결마다 따로 — 자막 그림 읽기(POST /ocr, 0.1초 남짓)가 다른 탭의 자막 묻기(0.7초마다)를 막지 않게.
            ThreadPool.QueueUserWorkItem(delegate { Answer(c); });
        }
    }

    const int MaxBody = 4 * 1024 * 1024; // 자막 줄 그림(RGBA base64) — 보통 0.2~0.4MB

    static void Answer(System.Net.Sockets.TcpClient c)
    {
        try
        {
            using (c)
            {
                c.ReceiveTimeout = 3000;
                c.SendTimeout = 3000;
                System.IO.Stream s = c.GetStream();
                // 머리글(빈 줄까지)을 읽는다. 예전에는 2KB 한 번만 읽고 무엇을 물어도 자막 답을 했다(GET /caption).
                System.IO.MemoryStream got = new System.IO.MemoryStream();
                byte[] buf = new byte[16384];
                int headEnd = -1;
                while (headEnd < 0 && got.Length < 65536)
                {
                    int n = s.Read(buf, 0, buf.Length);
                    if (n <= 0) break;
                    got.Write(buf, 0, n);
                    headEnd = IndexOf(got.GetBuffer(), (int)got.Length, new byte[] { 13, 10, 13, 10 });
                }
                string head = System.Text.Encoding.ASCII.GetString(got.GetBuffer(), 0, headEnd < 0 ? (int)got.Length : headEnd);
                string[] lines = head.Split(new string[] { "\r\n" }, StringSplitOptions.None);
                string[] first = lines[0].Split(' ');
                string method = first.Length > 0 ? first[0] : "", path = first.Length > 1 ? first[1] : "";
                string origin = "";
                int length = 0;
                foreach (string h in lines)
                {
                    int k = h.IndexOf(':');
                    if (k <= 0) continue;
                    string name = h.Substring(0, k).Trim().ToLowerInvariant(), val = h.Substring(k + 1).Trim();
                    if (name == "origin") origin = val;
                    else if (name == "content-length") int.TryParse(val, out length);
                }
                if (method == "POST" && path.StartsWith("/ocr"))
                {
                    // 확장(chrome-extension://)·몽키만 — 웹 페이지가 이 PC 의 도우미에게 일을 시키지 못하게.
                    if (origin.Length > 0 && !origin.StartsWith("chrome-extension://") && !origin.StartsWith("moz-extension://"))
                    {
                        Send(s, "403 Forbidden", "{\"ocr\":0,\"err\":\"origin\"}");
                        return;
                    }
                    if (headEnd < 0 || length <= 0 || length > MaxBody)
                    {
                        Send(s, "413 Payload Too Large", "{\"ocr\":0,\"err\":\"size\"}");
                        return;
                    }
                    byte[] body = new byte[length];
                    int have = (int)got.Length - (headEnd + 4);
                    Buffer.BlockCopy(got.GetBuffer(), headEnd + 4, body, 0, Math.Min(have, length));
                    while (have < length)
                    {
                        int n = s.Read(body, have, length - have);
                        if (n <= 0) break;
                        have += n;
                    }
                    string answer;
                    try { answer = engine.Call("hardsub", "", System.Text.Encoding.UTF8.GetString(body, 0, have), 8000)[0]; }
                    catch (Exception e)
                    {
                        answer = new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(
                            new Dictionary<string, object> { { "ocr", 0 }, { "err", e.Message } });
                    }
                    Send(s, "200 OK", answer);
                    return;
                }
                // GET /caption (그 밖의 무엇을 물어도) — 지금 자막
                Dictionary<string, object> d = new Dictionary<string, object>();
                lock (lk)
                {
                    d["on"] = On;
                    d["text"] = latest;
                    d["age"] = (int)(DateTime.Now - latestAt).TotalMilliseconds;
                }
                d["cc"] = ChromeCc();
                d["ccLang"] = ccLang;
                d["ccTr"] = ccTr;
                d["ko"] = latest.Length == 0 && (DateTime.Now - koreanAt).TotalSeconds < 6;
                d["dead"] = dead;
                d["ocr"] = 1; // 이 도우미는 화면 자막 그림을 읽는다(POST /ocr) — 확장이 옛 도우미와 가린다
                lastPolled = DateTime.Now;
                Send(s, "200 OK", new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(d));
            }
        }
        catch (Exception) { /* 끊긴 연결 */ }
    }

    // 'Access-Control-Allow-Origin' 은 붙이지 않는다 — 붙이면 아무 웹사이트나 사용자가 듣는 말(자막)을 읽어 갈 수
    // 있다(2026-11-04 전수검사). 확장·몽키는 권한 있는 요청(GM_xmlhttpRequest)이라 이 머리글 없이도 읽는다.
    static void Send(System.IO.Stream s, string status, string json)
    {
        byte[] body = System.Text.Encoding.UTF8.GetBytes(json);
        byte[] head = System.Text.Encoding.ASCII.GetBytes("HTTP/1.1 " + status + "\r\nContent-Type: application/json; charset=utf-8\r\n"
            + "Cache-Control: no-store\r\nConnection: close\r\nContent-Length: " + body.Length + "\r\n\r\n");
        s.Write(head, 0, head.Length);
        s.Write(body, 0, body.Length);
    }

    static int IndexOf(byte[] a, int len, byte[] pat)
    {
        for (int i = 0; i + pat.Length <= len; i++)
        {
            int k = 0;
            while (k < pat.Length && a[i + k] == pat[k]) k++;
            if (k == pat.Length) return i;
        }
        return -1;
    }

    // 크롬 설정의 '실시간 자막' 이 켜져 있는가("on"/"off", 모르면 ""). 꺼져 있으면 옮길 글자가 없다 — 사용자
    // (2026-11-01)가 설정 화면에서 그 스위치를 끈 채 '번역 자막이 없다' 고 했다. 확장이 영상 위·창에 알린다.
    // 마지막으로 쓴 프로필의 Preferences 를, 파일이 바뀌었을 때만 다시 읽는다(키가 없으면 기본값 = 꺼짐).
    static string ccState = "";
    static string ccLang = ""; // 크롬이 받아 적는 언어(ko-KR, th-TH …) — 영상 언어와 다르면 엉뚱한 글자가 나온다
    static bool ccTr; // 크롬 '자막 번역' — 켜 두면 크롬이 먼저 옮겨 단어집이 쓰이지 않는다
    static DateTime ccChecked = DateTime.MinValue;
    static DateTime ccFileTime = DateTime.MinValue;
    static string ccFile = "";
    static DateTime stateTime = DateTime.MinValue;

    static string ChromeCc()
    {
        if ((DateTime.Now - ccChecked).TotalMilliseconds < 2000) return ccState;
        ccChecked = DateTime.Now;
        try
        {
            string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Google\\Chrome\\User Data");
            string localState = Path.Combine(root, "Local State");
            if (!File.Exists(localState)) return ccState = "";
            DateTime lt = File.GetLastWriteTime(localState);
            if (lt != stateTime || ccFile.Length == 0)
            {
                stateTime = lt;
                Match p = Regex.Match(File.ReadAllText(localState), "\"last_used\":\"([^\"]+)\"");
                ccFile = Path.Combine(root, p.Success ? Regex.Unescape(p.Groups[1].Value) : "Default", "Preferences");
                ccFileTime = DateTime.MinValue;
            }
            if (!File.Exists(ccFile)) return ccState = "";
            DateTime ft = File.GetLastWriteTime(ccFile);
            if (ft == ccFileTime) return ccState;
            ccFileTime = ft;
            string text;
            using (FileStream f = new FileStream(ccFile, FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (StreamReader r = new StreamReader(f, System.Text.Encoding.UTF8))
                text = r.ReadToEnd();
            ccState = Regex.IsMatch(text, "\"live_caption_enabled\":\\s*true") ? "on" : "off";
            Match lang = Regex.Match(text, "\"live_caption_language\":\\s*\"([^\"]+)\"");
            ccLang = lang.Success ? lang.Groups[1].Value : "en-US"; // 크롬 기본값
            ccTr = Regex.IsMatch(text, "\"live_translate_enabled\":\\s*true");
        }
        catch (Exception) { ccFileTime = DateTime.MinValue; } // 크롬이 쓰는 중 — 다음에 다시
        return ccState;
    }

    // ---- 크롬 자막 창 치우기 ----
    // 사용자(2026-11-02, 쇼츠·페이스북): 크롬 자막 창(검은 상자)이 댓글·영상을 가리고 한국어 영상에도 떠서 불편하다.
    // 한국어는 확장이 영상 위에 유튜브 자막처럼 띄우므로, 확장이 10분 안에 물어 왔으면 그 창을 화면 아래 밖으로
    // 옮겨 둔다. 창은 살아 있어 UI Automation 으로 계속 읽힌다(2026-11-02 시험 크롬: 옮긴 뒤 크롬이 되돌리지 않음).
    // 크롬이 다시 화면에 놓으면 다음 Tick 에 또 치운다. 확장이 크롬에서 없어지거나, 도우미에서 끄거나, 도우미를 끝내면
    // 제자리로 돌려놓는다. 확장 없이 도우미만 쓰면 예전처럼 자막 창 위를 한국어로 덮는다.
    // 확장은 '재생 중인' 영상이 있을 때만 묻는다. 그래서 유튜브를 멈춰 두면 10분 뒤에 '확장이 없다' 고 보고 창을 화면에
    // 되돌려, 마지막 말이 적힌 검은 상자가 바탕화면에 떴다(사용자 2026-12-19·12-23. 크롬은 멈춘 영상의 자막 창을 닫지 않는다).
    // 이제는 확장이 살아 있는지로 본다: 확장은 크롬이 켜져 있는 동안 번역 다리(ChromeLink.cs MtBridge)를 열어 둔다 —
    // 그 통로가 있으면 물어 온 것과 같이 친다. 통로가 잠깐 끊겨도(도우미 업데이트·확장 새로 고침) 10분은 그대로 둔다.
    const int TuckMinutes = 10;
    static IntPtr bubble = IntPtr.Zero;
    static Native.RECT home;
    static bool haveHome, stopping, toldBack;
    static readonly DateTime startedAt = DateTime.Now;
    static DateTime linkSeen = DateTime.MinValue, linkChecked = DateTime.MinValue;

    static bool WantTuck()
    {
        if (!On || stopping) return false;
        if ((DateTime.Now - linkChecked).TotalSeconds >= 3)
        {
            linkChecked = DateTime.Now;
            if (PipeThere(MtBridge.PipeName)) linkSeen = DateTime.Now;
        }
        DateTime last = lastPolled > linkSeen ? lastPolled : linkSeen;
        return (DateTime.Now - last).TotalMinutes < TuckMinutes;
    }

    // 그 이름의 통로가 이 PC 에 있나 — 붙지 않고 묻기만 한다(File.Exists 는 통로에 한 번 붙었다 끊는다).
    // 있는데 모두 쓰는 중이면 121(ERROR_SEM_TIMEOUT)로 온다.
    static bool PipeThere(string name)
    {
        return WaitNamedPipe(@"\\.\pipe\" + name, 1) || Marshal.GetLastWin32Error() == 121;
    }
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern bool WaitNamedPipe(string name, uint ms);

    static bool OnScreen(Native.RECT r)
    {
        Rectangle w = Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
        foreach (Screen s in Screen.AllScreens) if (s.Bounds.IntersectsWith(w)) return true;
        return false;
    }

    static void Tuck()
    {
        Native.RECT r;
        if (bubble == IntPtr.Zero || !Native.GetWindowRect(bubble, out r) || !OnScreen(r)) return;
        home = r;
        haveHome = true;
        toldBack = false;
        Native.SetWindowPos(bubble, IntPtr.Zero, r.Left, SystemInformation.VirtualScreen.Bottom + 200, 0, 0,
            Native.SWP_NOSIZE | Native.SWP_NOZORDER | Native.SWP_NOACTIVATE);
    }

    static void Untuck()
    {
        Native.RECT r;
        if (bubble == IntPtr.Zero || !Native.GetWindowRect(bubble, out r) || OnScreen(r)) return;
        // 치운 자리를 모르면(도우미가 치운 채 꺼졌다 켜짐) 확장이 다시 물을 틈을 준 뒤 주 화면 아래 가운데로.
        if (!haveHome && (DateTime.Now - startedAt).TotalSeconds < 5) return;
        Point to;
        if (haveHome) to = new Point(home.Left, home.Top);
        else
        {
            Rectangle wa = Screen.PrimaryScreen.WorkingArea;
            to = new Point(wa.Left + (wa.Width - (r.Right - r.Left)) / 2, wa.Bottom - (r.Bottom - r.Top) - 40);
        }
        // 다음에 '상자가 떴다' 는 말이 나오면 언제 왜 돌려놓았는지 알 수 있게(한 번만).
        if (!toldBack) Log.Write("실시간 자막: 크롬 자막 창을 화면에 돌려놓음 — " + (stopping ? "도우미를 끝냄" : !On ? "트레이에서 끔" : "확장이 " + TuckMinutes + "분 넘게 없음"));
        toldBack = true;
        Native.SetWindowPos(bubble, IntPtr.Zero, to.X, to.Y, 0, 0, Native.SWP_NOSIZE | Native.SWP_NOZORDER | Native.SWP_NOACTIVATE);
    }

    // 도우미를 끝낼 때(UI 스레드) 치운 자막 창을 돌려놓는다.
    public static void Stop()
    {
        stopping = true;
        try { Untuck(); } catch (Exception) { }
    }

    static void Loop()
    {
        while (true)
        {
            int wait = 350;
            try { wait = Tick(); }
            catch (Exception) { label = null; Publish(""); Hide(); } // 자막 창이 닫혔다
            Thread.Sleep(wait);
        }
    }

    // 다음 볼 때까지 쉴 시간(ms)을 돌려준다. 자막 창이 없으면 천천히 찾는다.
    static int Tick()
    {
        if (stopping) return 1000;
        if (!On) { Untuck(); Publish(""); Hide(); return 1000; }
        if (label == null) label = Find();
        if (label == null) { Publish(""); Hide(); CheckDead(); return 1500; }
        dead = false;
        missingSince = DateTime.MinValue;
        bool tuck = WantTuck();
        if (tuck) Tuck(); else Untuck();
        System.Windows.Rect b = label.Current.BoundingRectangle;
        // 크롬이 자막 창을 내렸다(말이 없음). 숨은 창의 글자 칸도 마지막 자리를 그대로 알려 줘서(2026-11-04 사용자 PC:
        // 영상 탭을 닫은 뒤에도 덮는 창이 화면 가운데 남았다) 창이 보이는지를 먼저 본다. 치워 둔 창은 화면 밖이라 글자 칸 크기는 안 본다.
        if (!Native.IsWindowVisible(bubble) || (!tuck && (b.IsEmpty || b.Width < 30 || b.Height < 10))) { Hide(); return 500; }
        if (!seen) { seen = true; Log.Write("실시간 자막: 크롬 자막 창을 찾음 — 한국어로 옮깁니다"); }
        List<bool> glued = new List<bool>();
        List<string> lines = Lines(label, glued);
        if (lines.Count == 0) { Publish(""); Hide(); return 350; }
        string all = string.Join(" ", lines.ToArray());
        // 한국어 영상 — 크롬 '자막 번역' 을 꺼 두면 받아 적은 글자에 한글이 있을 때는 한국어 말뿐이다(태국어·영어 말은
        // 한글로 적히지 않는다). 띄우지 않는다(사용자 2026-11-02: 한국 영상에도 자막이 떠서 불편). 자막 번역을 켜 두면
        // 외국어 영상도 한국어로 와서 가려낼 수 없다.
        if (!ccTr && Hangul.IsMatch(all)) { koreanAt = DateTime.Now; Publish(""); Hide(); return 350; }
        // 크롬 '자막 번역' 으로 모두 한국어면 옮길 것 없이 그대로 내준다.
        bool allKorean = Hangul.IsMatch(all) && !HasOther(all);
        for (int i = 0; i < lines.Count && !allKorean; i++)
        {
            string line = lines[i];
            lock (lk) { if (done.ContainsKey(line) || asking.Contains(line)) continue; }
            // 크롬 '자막 번역' 을 켜 두면 다 옮긴 줄은 한국어로, 아직 받아 적는 끝부분만 태국어로 온다(2026-11-01
            // 실제로 섞여 왔다). 한국어가 든 줄은 묻지 않고 한국어 부분만 보인다 — 한국어를 다시 번역에 넣으면 같은
            // 말이 돌아와 '번역 결과가 비어 있습니다' 로 실패했다.
            if (Hangul.IsMatch(line))
            {
                string kept = MyLang.Code == "th" ? line.Trim() : Regex.Replace(ThaiRun.Replace(line, " "), "\\s{2,}", " ").Trim();
                lock (lk) done[line] = kept;
                continue;
            }
            if (i == lines.Count - 1)
            {
                // 아직 받아 적는 줄 — 글자가 0.7초 그대로면(말이 멈추면) 옮긴다.
                if (line != tail) { tail = line; tailSince = DateTime.Now; continue; }
                if ((DateTime.Now - tailSince).TotalMilliseconds < 700) continue;
            }
            Ask(line);
        }
        // 옮겨도 그대로인 줄뿐이면 내 말 영상이다 — 글자로 못 가리는 언어(영어 사용자의 영어 영상, 일본어 사용자의 일본어 영상)에서도
        // 한국어 영상처럼 띄우지 않는다. 다른 말이 한 줄이라도 옮겨지면 다시 나온다.
        if (!ccTr && !allKorean && MyLang.Unsure)
        {
            int told = 0, same = 0;
            lock (lk)
                foreach (string line in lines)
                {
                    string k;
                    if (!done.TryGetValue(line, out k) || k.Length == 0) continue;
                    told++;
                    if (App.SameText(k, line)) same++;
                }
            if (told > 0 && same == told) { koreanAt = DateTime.Now; Publish(""); Hide(); return 350; }
        }
        // 크롬은 자막 창 너비에서 줄을 바꿔 한국어 낱말이 두 줄로 갈린다(2026-11-02 사용자 크롬: '오토 / 바이', '설 / 치가').
        // 그대로 이어 붙이면 영상 위에 '오토 바이' 로 나오니, 낱말 가운데서 갈린 한국어 줄은 앞 줄에 바로 붙인다.
        List<string> ko = new List<string>();
        lock (lk)
        {
            for (int i = 0; i < lines.Count; i++)
            {
                string k = lines[i];
                if (!allKorean && (!done.TryGetValue(lines[i], out k) || k.Length == 0)) continue;
                k = k.Trim();
                if (k.Length == 0) continue;
                if (glued[i] && ko.Count > 0 && MyLetters.IsMatch(lines[i]) && MyLetters.IsMatch(lines[i - 1])) ko[ko.Count - 1] += k;
                else ko.Add(k);
            }
        }
        string shown = StripNotes(string.Join("\n", ko.ToArray()));
        ko = new List<string>();
        foreach (string s in shown.Split('\n')) if (s.Trim().Length > 0) ko.Add(s.Trim());
        Publish(string.Join("\n", ko.ToArray()));
        // 확장이 이 한국어를 받아 영상 위에 띄우고 있으면 크롬 자막 창은 치워 두었으니 덮지 않는다.
        if (ko.Count == 0 || allKorean || WantTuck()) { Hide(); return 350; }
        Rectangle r = new Rectangle((int)b.X, (int)b.Y, (int)b.Width, (int)b.Height);
        cover.BeginInvoke((MethodInvoker)delegate { cover.Set(r, ko); });
        return 350;
    }

    static void Ask(string line)
    {
        lock (lk) asking.Add(line);
        ThreadPool.QueueUserWorkItem(delegate
        {
            string ko = "";
            try { ko = engine.Call("caption", "", ThaiGap.Replace(line, "$1"), 10000)[0]; }
            catch (Exception e) { Log.Write("실시간 자막 번역 실패: " + e.Message); }
            lock (lk)
            {
                asking.Remove(line);
                if (done.Count > 600) done.Clear();
                done[line] = ko ?? "";
            }
        });
    }

    // 브라우저 창(큰 창)은 건너뛰고 작은 크롬 창 안에서 자막 글자 칸을 찾는다.
    static AutomationElement Find()
    {
        PropertyCondition chrome = new PropertyCondition(AutomationElement.ClassNameProperty, "Chrome_WidgetWin_1");
        PropertyCondition cap = new PropertyCondition(AutomationElement.ClassNameProperty, "CaptionBubbleLabel");
        foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, chrome))
        {
            System.Windows.Rect r = w.Current.BoundingRectangle;
            if (r.IsEmpty || r.Width > 1400 || r.Height > 900) continue;
            AutomationElement found = w.FindFirst(TreeScope.Descendants, cap);
            if (found != null) { bubble = (IntPtr)w.Current.NativeWindowHandle; return found; }
        }
        return null;
    }

    // ---- 크롬 자막 창이 닫혀 실시간 자막이 멈춤 ----
    // 2026-11-03 사용자 크롬: 아침에 되던 실시간 자막이 어느새 어떤 영상에서도 안 나왔다. 크롬은 '실시간 자막' 이 켜져
    // 있으면 시작할 때 자막 창(숨은 창, 주인 창 없음)을 한 번 만들어 두는데, 그 창이 없어져 있었고 소리가 나도 받아 적지
    // 않았다. 시험 크롬(2026-11-04): 그 창을 닫으면 다시 생기지 않고, 설정의 '실시간 자막' 을 껐다 켜면 새로 생긴다.
    // 확장이 묻는 동안 5초마다 숨은 창까지 뒤져, 자막 글자 칸이 든 크롬 창이 하나도 없으면(크롬이 켜진 지 30초, 없어진 지
    // 15초가 지나면) 확장에 dead 로 알린다 — 확장이 '크롬 실시간 자막 고치기'(ChromeLink cc-reset)를 내민다.
    static volatile bool dead;
    static DateTime missingSince = DateTime.MinValue;
    static DateTime deadChecked = DateTime.MinValue;

    static void CheckDead()
    {
        if ((DateTime.Now - deadChecked).TotalSeconds < 5 || (DateTime.Now - lastPolled).TotalSeconds > 60) return;
        deadChecked = DateTime.Now;
        List<int> pids = ChromePids();
        if (ccState != "on" || pids == null || !SodaReady() || CaptionWindowExists(pids))
        {
            if (dead) Log.Write("실시간 자막: 크롬 자막 창이 다시 생겼습니다");
            dead = false;
            missingSince = DateTime.MinValue;
            return;
        }
        if (missingSince == DateTime.MinValue) missingSince = DateTime.Now;
        if (dead || (DateTime.Now - missingSince).TotalSeconds < 15) return;
        dead = true;
        Log.Write("실시간 자막: 크롬 자막 창이 없습니다 — 크롬이 받아 적지 않습니다(설정의 '실시간 자막' 을 껐다 켜면 되살아남)");
    }

    // 켜져 있는 크롬 프로세스들. 크롬이 켜진 지 30초가 안 됐으면(자막 창을 만들 틈) 또는 크롬이 없으면 null.
    static List<int> ChromePids()
    {
        List<int> ids = new List<int>();
        DateTime first = DateTime.MaxValue;
        foreach (Process p in Process.GetProcessesByName("chrome"))
        {
            try { if (p.StartTime < first) first = p.StartTime; } catch (Exception) { }
            ids.Add(p.Id);
            p.Dispose();
        }
        return ids.Count == 0 || (DateTime.Now - first).TotalSeconds < 30 ? null : ids;
    }

    // 크롬은 받아 적는 언어 꾸러미를 다 받기 전에는 자막 창을 만들지 않는다 — 막 켠 사람에게 '멈춤' 이라 하지 않게.
    static bool SodaReady()
    {
        string root = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Google\\Chrome\\User Data");
        string soda = Path.Combine(root, "SODA");
        return Directory.Exists(soda) && Directory.GetDirectories(soda).Length > 0
            && Directory.Exists(Path.Combine(root, "SODALanguagePacks", ccLang.Length > 0 ? ccLang : "en-US"));
    }

    // 크롬의 주인 없는 창(숨은 것까지) 가운데 자막 글자 칸이 든 것이 있는가. 숨은 자막 창도 UI Automation 으로 글자 칸이
    // 보인다(2026-11-04 사용자 크롬, 70ms). 이름이 있는 창만 본다(크롬의 이름 없는 숨은 창은 많다).
    static bool CaptionWindowExists(List<int> pids)
    {
        List<IntPtr> wins = new List<IntPtr>();
        EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            uint pid;
            Native.GetWindowThreadProcessId(h, out pid);
            if (!pids.Contains((int)pid) || Native.GetWindow(h, 4) != IntPtr.Zero || GetWindowTextLength(h) == 0) return true; // 4 = GW_OWNER
            StringBuilder c = new StringBuilder(32);
            GetClassName(h, c, c.Capacity);
            if (c.ToString() == "Chrome_WidgetWin_1") wins.Add(h);
            return true;
        }, IntPtr.Zero);
        PropertyCondition cap = new PropertyCondition(AutomationElement.ClassNameProperty, "CaptionBubbleLabel");
        foreach (IntPtr h in wins)
        {
            // 보이는 큰 창(브라우저)은 건너뛴다 — 보이는 자막 창은 Find 가 이미 찾는다.
            Native.RECT r;
            if (Native.IsWindowVisible(h) && Native.GetWindowRect(h, out r) && (r.Right - r.Left > 1400 || r.Bottom - r.Top > 900)) continue;
            try { if (AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants, cap) != null) return true; }
            catch (Exception) { }
        }
        return false;
    }

    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc fn, IntPtr l);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr h);

    // 보이는 줄마다 한 칸. glued[i] = 앞 줄 끝에 빈칸이 없다(크롬이 낱말 가운데서 줄을 바꿨다 — 낱말 사이에서
    // 바꾼 줄은 끝에 빈칸이 남는다).
    static List<string> Lines(AutomationElement lab, List<bool> glued)
    {
        List<string> list = new List<string>();
        bool open = false;
        foreach (AutomationElement k in lab.FindAll(TreeScope.Children, Condition.TrueCondition))
        {
            string n = k.Current.Name;
            if (string.IsNullOrEmpty(n) || n.Trim().Length == 0) continue;
            list.Add(n.Trim());
            glued.Add(open);
            open = !char.IsWhiteSpace(n[n.Length - 1]);
        }
        if (list.Count == 0)
        {
            string n = lab.Current.Name;
            if (!string.IsNullOrEmpty(n) && n.Trim().Length > 0) { list.Add(n.Trim()); glued.Add(false); }
        }
        return list;
    }

    static void Hide()
    {
        if (cover != null && cover.IsHandleCreated) cover.BeginInvoke((MethodInvoker)delegate { if (cover.Visible) cover.Hide(); });
    }
}

// 자막 글자 자리를 덮는 한국어 창. 크롬 자막 상자 색(어두운 회색)에 흰 글자, 클릭은 아래로 통과한다.
class CaptionCover : Form
{
    List<string> lines = new List<string>();
    Rectangle at = Rectangle.Empty;

    public CaptionCover()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        BackColor = Color.FromArgb(32, 33, 36);
        Opacity = 0.97; // 겹친 창(layered) — 클릭 통과(WS_EX_TRANSPARENT)에 필요하다
        DoubleBuffered = true;
    }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams
    {
        get
        {
            CreateParams cp = base.CreateParams;
            cp.ExStyle |= Native.WS_EX_TOPMOST | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE | Native.WS_EX_LAYERED | Native.WS_EX_TRANSPARENT;
            return cp;
        }
    }

    public void Set(Rectangle r, List<string> ko)
    {
        bool same = r == at && Visible && string.Join("\n", ko.ToArray()) == string.Join("\n", lines.ToArray());
        lines = ko;
        at = r;
        // 크롬 자막 창도 맨 위라서, 바뀔 때마다 그 위로 다시 올린다.
        Native.SetWindowPos(Handle, Native.HWND_TOPMOST, r.X, r.Y, r.Width, r.Height, Native.SWP_NOACTIVATE);
        if (!Visible) Native.ShowWindow(Handle, Native.SW_SHOWNOACTIVATE);
        if (!same) Invalidate();
    }

    // 칸에 다 들어가는 가장 큰 글자(22→14px)로, 아래쪽에 붙여 쓴다. 14px 로도 넘치면 오래된 줄부터 뺀다.
    // (여러 줄 글자는 TextFormatFlags.Bottom 이 먹지 않아 높이를 재서 직접 내린다.)
    protected override void OnPaint(PaintEventArgs e)
    {
        TextFormatFlags f = TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix;
        Rectangle box = new Rectangle(8, 4, Math.Max(10, Width - 16), Math.Max(10, Height - 8));
        List<string> show = new List<string>(lines);
        while (show.Count > 0)
        {
            string text = string.Join("\n", show.ToArray());
            for (int px = 22; px >= 14; px -= 2)
            {
                using (Font font = new Font("Malgun Gothic", px, FontStyle.Regular, GraphicsUnit.Pixel))
                {
                    Size need = TextRenderer.MeasureText(text, font, new Size(box.Width, 0), f);
                    if (need.Height <= box.Height || (px == 14 && show.Count == 1))
                    {
                        Rectangle at2 = new Rectangle(box.X, Math.Max(box.Y, box.Bottom - need.Height), box.Width, Math.Min(box.Height, need.Height));
                        TextRenderer.DrawText(e.Graphics, text, font, at2, Color.White, BackColor, f);
                        return;
                    }
                }
            }
            show.RemoveAt(0);
        }
    }
}
