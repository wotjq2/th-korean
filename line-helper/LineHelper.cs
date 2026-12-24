// 번역 도우미(번역도우미.exe, 예전 이름 LINE 도우미) — 태국 사이트 한국어 스크립트를 크롬 밖 프로그램에 옮긴 것.
// LINE PC 는 웹페이지가 아니라 Qt 프로그램이라 스크립트가 들어갈 수 없다. 그래서 이 프로그램이 대신
//  - 보내기: LINE 입력칸 위의 막대(태·미·중·일·러·이·폴)에서 언어를 고르면, 한국어를 쓰고 Enter 한 번에
//    그 언어로 바꿔 붙여 넣고 보낸다. 고른 언어는 끌 때까지 유지된다(크롬 막대와 같다).
//  - 받기: LINE 에서 태국어 메시지를 복사하면 마우스 옆에 한국어를 띄운다. LINE 은 메시지 글자를
//    다른 프로그램에 보여 주지 않아(접근성 이름이 비어 있다, 2026-10-24 확인) 메신저처럼 저절로 달 수는 없다.
//  - 화면 번역(ScreenKorean.cs): 아무 프로그램 창이든 Ctrl+Alt+K 로 영어 글자를 그 자리에 한국어로 덮는다.
//  - 업데이트(Updater.cs): GitHub 의 새 판을 스스로 받아 바꾼다. 처음 설치는 install.ps1(명령 한 줄).
// 번역은 engine.js(node)가 th-korean.user.js 를 그대로 불러 메신저와 같은 길로 한다.
// 빌드: build.cmd (윈도우에 들어 있는 .NET Framework 4 csc, C# 5 문법).

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Automation;
using System.Windows.Forms;
using Microsoft.Win32;

// 작업 관리자에 보이는 이름.
[assembly: System.Reflection.AssemblyTitle("번역 도우미")]
[assembly: System.Reflection.AssemblyProduct("번역 도우미")]

static class Native
{
    public delegate IntPtr HookProc(int nCode, IntPtr wParam, IntPtr lParam);

    [StructLayout(LayoutKind.Sequential)]
    public struct KBDLLHOOKSTRUCT { public uint vkCode, scanCode, flags, time; public IntPtr dwExtraInfo; }

    [StructLayout(LayoutKind.Sequential)]
    public struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr dwExtraInfo; }

    [StructLayout(LayoutKind.Sequential)]
    public struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr dwExtraInfo; }

    [StructLayout(LayoutKind.Explicit)]
    public struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }

    [StructLayout(LayoutKind.Sequential)]
    public struct INPUT { public uint type; public InputUnion u; }

    [StructLayout(LayoutKind.Sequential)]
    public struct RECT { public int Left, Top, Right, Bottom; }

    [DllImport("user32.dll", SetLastError = true)] public static extern IntPtr SetWindowsHookEx(int idHook, HookProc fn, IntPtr hMod, uint threadId);
    [DllImport("user32.dll")] public static extern bool UnhookWindowsHookEx(IntPtr hhk);
    [DllImport("user32.dll")] public static extern IntPtr CallNextHookEx(IntPtr hhk, int nCode, IntPtr wParam, IntPtr lParam);
    [DllImport("kernel32.dll")] public static extern IntPtr GetModuleHandle(string name);
    [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint pid);
    [DllImport("user32.dll")] public static extern short GetAsyncKeyState(int vk);
    [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
    [DllImport("user32.dll")] public static extern bool GetWindowRect(IntPtr hWnd, out RECT r);
    [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr hWnd, uint flags);
    [DllImport("user32.dll")] public static extern bool AddClipboardFormatListener(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool RemoveClipboardFormatListener(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
    [DllImport("user32.dll")] public static extern bool SetProcessDpiAwarenessContext(IntPtr ctx);
    [DllImport("user32.dll")] public static extern bool MessageBeep(uint type);
    [DllImport("user32.dll")] public static extern bool PrintWindow(IntPtr hWnd, IntPtr hdc, uint flags);
    [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll", EntryPoint = "GetWindowLongPtrW")] public static extern IntPtr GetWindowLongPtr(IntPtr hWnd, int index);
    [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr hWnd, uint cmd);
    [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr hWnd, IntPtr after, int x, int y, int cx, int cy, uint flags);
    public const int GWL_EXSTYLE = -20;
    public const uint SWP_NOSIZE = 1, SWP_NOMOVE = 2, SWP_NOZORDER = 4, SWP_NOACTIVATE = 0x10, SWP_SHOWWINDOW = 0x40;
    [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr hWnd, int cmd);
    public const int SW_SHOWNOACTIVATE = 4;
    public static readonly IntPtr HWND_TOPMOST = (IntPtr)(-1), HWND_NOTOPMOST = (IntPtr)(-2);
    [DllImport("user32.dll", EntryPoint = "SetWindowLongPtrW")] public static extern IntPtr SetWindowLongPtr(IntPtr hWnd, int index, IntPtr value);
    [DllImport("user32.dll")] public static extern IntPtr GetDC(IntPtr hWnd);
    [DllImport("user32.dll")] public static extern int ReleaseDC(IntPtr hWnd, IntPtr dc);
    [DllImport("gdi32.dll")] public static extern IntPtr CreateCompatibleDC(IntPtr dc);
    [DllImport("gdi32.dll")] public static extern bool DeleteDC(IntPtr dc);
    [DllImport("gdi32.dll")] public static extern IntPtr SelectObject(IntPtr dc, IntPtr obj);
    [DllImport("gdi32.dll")] public static extern bool DeleteObject(IntPtr obj);

    [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
    [StructLayout(LayoutKind.Sequential)] public struct SIZE { public int W, H; }
    [StructLayout(LayoutKind.Sequential, Pack = 1)] public struct BLENDFUNCTION { public byte BlendOp, BlendFlags, SourceConstantAlpha, AlphaFormat; }
    [DllImport("user32.dll", SetLastError = true)]
    public static extern bool UpdateLayeredWindow(IntPtr hWnd, IntPtr dst, ref POINT pt, ref SIZE size, IntPtr src, ref POINT srcPt, int key, ref BLENDFUNCTION blend, int flags);
    public const int WS_EX_LAYERED = 0x80000, WS_EX_TRANSPARENT = 0x20, ULW_ALPHA = 2, GWLP_HWNDPARENT = -8;
    public const uint PW_RENDERFULLCONTENT = 2;

    public const int WH_KEYBOARD_LL = 13;
    public const int WM_KEYDOWN = 0x100, WM_KEYUP = 0x101, WM_SYSKEYDOWN = 0x104, WM_SYSKEYUP = 0x105;
    public const int WM_CLIPBOARDUPDATE = 0x031D, WM_MOUSEACTIVATE = 0x21, MA_NOACTIVATE = 3;
    public const int WS_EX_TOPMOST = 0x8, WS_EX_TOOLWINDOW = 0x80, WS_EX_NOACTIVATE = 0x08000000;
    public const ushort VK_RETURN = 0x0D, VK_SHIFT = 0x10, VK_CONTROL = 0x11, VK_MENU = 0x12, VK_RIGHT = 0x27;
    public const ushort VK_LWIN = 0x5B, VK_RWIN = 0x5C;
    public const uint KEYEVENTF_EXTENDEDKEY = 1, KEYEVENTF_KEYUP = 2;
    public const uint GA_ROOT = 2;

    // 이 프로그램이 보낸 키 표시. 훅이 자기 키를 다시 가로채지 않게 한다.
    public static readonly IntPtr MARK = (IntPtr)0x4C494E45;

    static INPUT Key(ushort vk, bool up, bool ext)
    {
        INPUT i = new INPUT();
        i.type = 1;
        i.u.ki.wVk = vk;
        i.u.ki.dwFlags = (up ? KEYEVENTF_KEYUP : 0) | (ext ? KEYEVENTF_EXTENDEDKEY : 0);
        i.u.ki.dwExtraInfo = MARK;
        return i;
    }

    public static void Tap(ushort vk, bool ext)
    {
        INPUT[] a = { Key(vk, false, ext), Key(vk, true, ext) };
        SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT)));
    }

    public static void Ctrl(ushort vk)
    {
        INPUT[] a = { Key(VK_CONTROL, false, false), Key(vk, false, false), Key(vk, true, false), Key(VK_CONTROL, true, false) };
        SendInput((uint)a.Length, a, Marshal.SizeOf(typeof(INPUT)));
    }

    public static bool Down(int vk) { return (GetAsyncKeyState(vk) & 0x8000) != 0; }

    public static Rectangle WindowRect(IntPtr h)
    {
        RECT r;
        if (!GetWindowRect(h, out r)) return Rectangle.Empty;
        return Rectangle.FromLTRB(r.Left, r.Top, r.Right, r.Bottom);
    }
}

static class Log
{
    static readonly object Lock = new object();
    public static string FilePath;

    public static void Write(string msg)
    {
        try
        {
            lock (Lock)
            {
                FileInfo fi = new FileInfo(FilePath);
                if (fi.Exists && fi.Length > 2000000) File.Copy(FilePath, FilePath + ".old", true);
                if (fi.Exists && fi.Length > 2000000) File.Delete(FilePath);
                File.AppendAllText(FilePath, DateTime.Now.ToString("MM-dd HH:mm:ss.fff ") + msg + "\r\n", Encoding.UTF8);
            }
        }
        catch { }
    }
}

// node engine.js 와 한 줄씩 JSON 을 주고받는다. 죽으면 다음 요청 때 다시 띄운다.
// '내 언어'(2026-11-05): 크롬 '멀티 번역기' 창에서 고른 기준 언어(구글 번역 코드). 확장이 도우미를 부를 때마다 같이
// 보내고(background.js → ChromeLink.Handle → Save) data\mylang.txt 에 둔다. 'ko' 면 예전과 똑같다. 다른 언어면 엔진이
// 같은 파일을 읽어 LINE 말풍선·화면 번역·자막을 그 언어로 옮기고(engine.js), 이 프로그램의 메뉴·알림 글도 T() 로 옮긴다.
static class MyLang
{
    public static string Code = "ko";
    public static bool Ko { get { return Code == "ko"; } }
    public static event Action Changed; // 언어가 바뀌었거나 옮긴 글이 새로 왔다 — 메뉴·막대를 다시 그린다
    static string dataDir;
    static Engine engine;
    static DateTime fileTime = DateTime.MinValue;
    static readonly object lk = new object();
    static Dictionary<string, string> tr = new Dictionary<string, string>();
    static readonly List<string> queue = new List<string>();
    static readonly HashSet<string> queued = new HashSet<string>();
    static bool flushing;
    static readonly Regex Valid = new Regex("^[a-z]{2,3}(-[A-Za-z]{2,4})?$");
    static readonly JavaScriptSerializer json = new JavaScriptSerializer();

    // 화면 글 표(2026-12-15): 단어장 저장소의 ui-<내 언어>.txt — 30개 언어로 사람이 고른 메뉴·알림 글. 확장의 창·페이지와 같은 표다.
    // 구글이 옮긴 글(tr)보다 먼저 쓴다. 전에는 메뉴를 구글에 한국어로 물어 '끄기' 가 엉뚱한 말로, 이름이 창마다 다르게 나왔다.
    // 받은 표는 data\ui-table-<언어>.json 에 두어 다음에 켤 때는 처음부터 보인다. 6시간마다 새로 받는다.
    static Dictionary<string, string> table = new Dictionary<string, string>(); // 빈칸 없앤 소문자 한국어 → 내 언어
    static string tableText = "";
    static DateTime tableNext = DateTime.MinValue;
    static readonly object tableLk = new object();
    // 글 조각을 끊는 자리 — 스크립트의 UI_RUN 과 같다(따옴표·화살표·줄바꿈에서 끊는다).
    static readonly Regex Run = new Regex("[ㄱ-ㆎ가-힣](?:[^\\n\"“”'‘’「」→←<>{}\\[\\]|]*[ㄱ-ㆎ가-힣.…!?])?");

    static string FileIn(string dir) { return Path.Combine(dir, "mylang.txt"); }

    // 크롬이 부른 짧은 실행(ChromeLink)에서: 받은 언어가 지금 것과 다르면 적는다. 켜져 있는 도우미가 알아챈다(Poll).
    public static void Save(string dir, string code)
    {
        code = (code ?? "").Trim();
        if (!Valid.IsMatch(code)) return;
        try
        {
            string f = FileIn(dir), now = File.Exists(f) ? File.ReadAllText(f).Trim() : "ko";
            if (now != code) { Directory.CreateDirectory(dir); File.WriteAllText(f, code); }
        }
        catch { }
    }

    public static void Init(string dir, Engine e)
    {
        dataDir = dir;
        engine = e;
        Poll();
    }

    // 파일이 바뀌었으면 다시 읽는다. 바뀌었으면 true(엔진을 다시 띄우고 말풍선을 새로 옮긴다 — 부르는 쪽).
    public static bool Poll()
    {
        string f = FileIn(dataDir);
        DateTime t = File.Exists(f) ? File.GetLastWriteTimeUtc(f) : DateTime.MinValue;
        if (t == fileTime) return false;
        fileTime = t;
        string code = "ko";
        try { if (t != DateTime.MinValue) code = File.ReadAllText(f).Trim(); } catch { }
        if (!Valid.IsMatch(code)) code = "ko";
        if (code == Code && tr.Count > 0) return false;
        bool changed = code != Code;
        lock (lk)
        {
            Code = code;
            tr = new Dictionary<string, string>();
            queue.Clear();
            queued.Clear();
            table = new Dictionary<string, string>();
            tableText = "";
            tableNext = DateTime.MinValue;
            try
            {
                if (!Ko && File.Exists(TableFile)) UseTable(File.ReadAllText(TableFile, Encoding.UTF8));
            }
            catch { }
            try
            {
                string cf = CacheFile;
                if (!Ko && File.Exists(cf)) tr = json.Deserialize<Dictionary<string, string>>(File.ReadAllText(cf, Encoding.UTF8)) ?? new Dictionary<string, string>();
            }
            catch { }
        }
        if (changed) Log.Write("내 언어: " + Code);
        return changed;
    }

    static string CacheFile { get { return Path.Combine(dataDir, "ui-" + Code + ".json"); } }
    static string TableFile { get { return Path.Combine(dataDir, "ui-table-" + Code + ".json"); } }

    static bool UseTable(string text)
    {
        Dictionary<string, string> t = json.Deserialize<Dictionary<string, string>>(text);
        if (t == null || t.Count == 0) return false;
        table = t;
        tableText = text;
        return true;
    }

    // 표를 새로 받을 때가 됐으면 받는다(뒤에서 부른다 — 엔진이 답할 때까지 기다린다). 바뀌었으면 Changed.
    public static void RefreshTable()
    {
        if (Ko || engine == null || DateTime.UtcNow < tableNext) return;
        bool changed = false;
        lock (tableLk)
        {
            string code = Code;
            if (Ko || DateTime.UtcNow < tableNext) return;
            tableNext = DateTime.UtcNow.AddMinutes(5); // 못 받으면 5분 뒤 다시
            try
            {
                string text = engine.Call("uiTable", code, "", 20000)[0];
                lock (lk)
                {
                    if (code != Code) { tableNext = DateTime.MinValue; return; } // 그 사이 언어가 또 바뀌었다
                    if (text == tableText) tableNext = DateTime.UtcNow.AddHours(6);
                    else if (UseTable(text))
                    {
                        changed = true;
                        tableNext = DateTime.UtcNow.AddHours(6);
                        File.WriteAllText(TableFile, text, Encoding.UTF8);
                    }
                }
            }
            catch (Exception e) { Log.Write("화면 글 표를 받지 못함: " + e.Message); }
        }
        Action c = Changed;
        if (changed && c != null) try { c(); } catch { }
    }

    static string Squash(string s) { return Regex.Replace(s, "\\s+", "").ToLowerInvariant(); }

    // 표에 있는 글로: 글 전체가 열쇠면 그대로, 아니면 조각마다 — 조각이 하나라도 없으면 null(구글에 통째로 묻는다).
    static string FromTable(string ko)
    {
        if (table.Count == 0) return null;
        string v;
        if (table.TryGetValue(Squash(ko), out v)) return v;
        bool miss = false;
        string got = Run.Replace(ko, delegate (Match m)
        {
            string t;
            if (table.TryGetValue(Squash(m.Value), out t)) return t;
            miss = true;
            return m.Value;
        });
        return miss ? null : got;
    }

    // 이미 옮길 말을 아는 글인가(모르면 T 는 한국어를 돌려주고 뒤에서 옮긴다).
    public static bool Known(string ko)
    {
        if (Ko || string.IsNullOrEmpty(ko) || !HangulRe.IsMatch(ko)) return true;
        lock (lk) return FromTable(ko) != null || tr.ContainsKey(ko);
    }

    // 글자로 언어를 알아보기(스크립트의 SCRIPT_OF 와 같다). 로마자 언어는 null — 글자로는 못 가른다.
    static readonly Regex HangulRe = new Regex("[ㄱ-ㆎ가-힣]");
    static readonly Regex LatinRe = new Regex("[A-Za-zÀ-ɏ]");
    static readonly Regex LetterRe = new Regex("\\p{L}");
    public static Regex ScriptOf(string code)
    {
        switch ((code ?? "").Split('-')[0])
        {
            case "ko": return HangulRe;
            case "th": return new Regex("[฀-๿]");
            case "ja": return new Regex("[぀-ヿ一-鿿]");
            case "zh": case "yue": return new Regex("[一-鿿]");
            case "ar": case "ur": case "fa": return new Regex("[؀-ۿ]");
            case "he": return new Regex("[֐-׿]");
            case "hi": case "mr": case "ne": return new Regex("[ऀ-ॿ]");
            case "bn": return new Regex("[ঀ-৿]");
            case "te": return new Regex("[ఀ-౿]");
            case "ta": return new Regex("[஀-௿]");
            case "ru": case "uk": case "mn": return new Regex("[Ѐ-ӿ]");
            case "km": return new Regex("[ក-៿]");
            case "lo": return new Regex("[຀-໿]");
            case "my": return new Regex("[က-႟]");
            default: return null;
        }
    }
    static Regex script;
    static string scriptFor;
    public static Regex Script
    {
        get
        {
            string c = Code;
            if (scriptFor != c) { script = ScriptOf(c); scriptFor = c; }
            return script;
        }
    }
    // 글자만으로는 내 말인지 모르는 언어 — 로마자 언어와, 다른 언어도 같은 글자를 쓰는 언어(일본어·중국어의 한자, 아랍어·우르두어,
    // 힌디어·마라티어, 러시아어·몽골어). 엔진에 물어 그대로 오면 내 말로 본다. 2026-12-24 전에는 글자가 같으면 내 말로 보아, 일본어
    // 사용자에게 온 중국어·우르두어 사용자에게 온 아랍어를 옮기지 않았다.
    static readonly Regex SharedCode = new Regex("^(ja|zh|yue|ar|ur|hi|mr|ru|mn)(-|$)");
    public static bool Unsure { get { return Script == null || SharedCode.IsMatch(Code); } }
    // 글자 수를 셀 때(로마자 언어면 로마자).
    public static Regex CountScript { get { return Script ?? LatinRe; } }
    // 입력칸 글이 내 말인가(바꿔 보낼지). 한국어면 예전처럼 한글이 있으면.
    public static bool IsMine(string text, string target)
    {
        if (string.IsNullOrEmpty(text)) return false;
        if (Ko) return HangulRe.IsMatch(text);
        string tg = (target ?? "").Split('-')[0];
        Regex s = Script;
        // 간체 ↔ 번체는 바꾼다(중국 사람이 대만 사람에게)
        if (tg == Code.Split('-')[0]) return tg == "zh" && Regex.IsMatch(target, "-(TW|HK)$", RegexOptions.IgnoreCase) != (Code == "zh-TW") && s.IsMatch(text);
        if (s != null) return s.IsMatch(text);
        Regex t = ScriptOf(tg);
        return LetterRe.IsMatch(text) && !(t != null && t.IsMatch(text));
    }

    // 이 프로그램의 한국어 글을 내 언어로. 처음 보는 글은 한국어 그대로 돌려주고 뒤에서 옮겨 둔다(다 오면 Changed).
    public static string T(string ko)
    {
        if (Ko || string.IsNullOrEmpty(ko) || !HangulRe.IsMatch(ko)) return ko;
        lock (lk)
        {
            string v = FromTable(ko);
            if (v != null || tr.TryGetValue(ko, out v)) return v;
            if (queued.Add(ko)) queue.Add(ko);
            if (!flushing)
            {
                flushing = true;
                ThreadPool.QueueUserWorkItem(delegate { Flush(); });
            }
        }
        return ko;
    }

    static void Flush()
    {
        Thread.Sleep(200); // 한꺼번에 묻는 글(메뉴 열댓 줄)을 모은다
        RefreshTable(); // 처음 켰거나 언어를 막 바꿨으면 표부터 받는다
        while (true)
        {
            List<string> ask;
            string code;
            lock (lk)
            {
                if (queue.Count == 0) { flushing = false; break; }
                ask = queue.GetRange(0, Math.Min(60, queue.Count));
                queue.RemoveRange(0, ask.Count);
                code = Code;
                ask.RemoveAll(s => FromTable(s) != null); // 방금 받은 표에 있는 글은 구글에 묻지 않는다
            }
            if (ask.Count == 0) continue;
            string[] got = null;
            try
            {
                object[] arr = json.Deserialize<object[]>(engine.Call("ui", code, json.Serialize(ask), 20000)[0]);
                if (arr != null && arr.Length == ask.Count) got = Array.ConvertAll(arr, o => Convert.ToString(o));
            }
            catch (Exception e) { Log.Write("화면 글 옮기기 실패: " + e.Message); }
            lock (lk)
            {
                if (code != Code) continue; // 그 사이 언어가 또 바뀌었다
                for (int i = 0; i < ask.Count; i++)
                    tr[ask[i]] = got != null && !string.IsNullOrEmpty(got[i]) ? got[i].Trim() : ask[i];
                try { File.WriteAllText(CacheFile, json.Serialize(tr), Encoding.UTF8); } catch { }
            }
            Action c = Changed;
            if (c != null) try { c(); } catch { }
        }
    }
}

class Engine
{
    readonly string dir;
    readonly object lk = new object();
    readonly JavaScriptSerializer json = new JavaScriptSerializer();
    readonly Dictionary<int, TaskCompletionSource<Dictionary<string, object>>> waiting = new Dictionary<int, TaskCompletionSource<Dictionary<string, object>>>();
    readonly Dictionary<int, Process> owner = new Dictionary<int, Process>(); // 요청 → 그 요청을 받은 엔진
    Process proc;
    StreamWriter stdin;
    int nextId;

    public Engine(string dir) { this.dir = dir; }

    public static string FindNode()
    {
        // install.ps1 이 Node.js 가 없는 PC 에 받아 둔 휴대용 Node 가 먼저.
        string mine = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "node", "node.exe");
        if (File.Exists(mine)) return mine;
        foreach (string p in (Environment.GetEnvironmentVariable("PATH") ?? "").Split(';'))
        {
            try
            {
                string f = Path.Combine(p.Trim().Trim('"'), "node.exe");
                if (p.Trim().Length > 0 && File.Exists(f)) return f;
            }
            catch { }
        }
        string pf = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles), "nodejs", "node.exe");
        return File.Exists(pf) ? pf : null;
    }

    void Start()
    {
        ProcessStartInfo psi = new ProcessStartInfo(FindNode(), "\"" + Path.Combine(dir, "engine.js") + "\"");
        psi.UseShellExecute = false;
        psi.CreateNoWindow = true;
        psi.RedirectStandardInput = true;
        psi.RedirectStandardOutput = true;
        psi.RedirectStandardError = true;
        psi.StandardOutputEncoding = Encoding.UTF8;
        psi.StandardErrorEncoding = Encoding.UTF8;
        psi.WorkingDirectory = dir;
        // 구글이 막히면 크롬 내장 번역기를 빌려 쓸 통로 이름(ChromeLink.cs MtBridge — 크롬이 켜져 있을 때만 열려 있다)
        try { psi.EnvironmentVariables["TH_MT_PIPE"] = MtBridge.PipeName; } catch (Exception e) { Log.Write("번역 다리 이름을 못 정했습니다: " + e.Message); }
        proc = Process.Start(psi);
        stdin = new StreamWriter(proc.StandardInput.BaseStream, new UTF8Encoding(false));
        stdin.AutoFlush = true;
        stdin.NewLine = "\n";
        Process p = proc;
        new Thread(delegate () { ReadLoop(p); }) { IsBackground = true }.Start();
        new Thread(delegate ()
        {
            string line;
            while ((line = p.StandardError.ReadLine()) != null) Log.Write("[엔진] " + line);
        }) { IsBackground = true }.Start();
        Log.Write("엔진 시작 (pid " + proc.Id + ")");
    }

    void ReadLoop(Process p)
    {
        string line;
        while ((line = p.StandardOutput.ReadLine()) != null)
        {
            try
            {
                Dictionary<string, object> d = json.Deserialize<Dictionary<string, object>>(line);
                int id = Convert.ToInt32(d["id"]);
                TaskCompletionSource<Dictionary<string, object>> t;
                lock (lk)
                {
                    if (!waiting.TryGetValue(id, out t)) continue;
                    waiting.Remove(id);
                    owner.Remove(id);
                }
                t.TrySetResult(d);
            }
            catch (Exception e) { Log.Write("엔진 답 해석 실패: " + e.Message); }
        }
        // 이 엔진에 보낸 요청만 실패로 — 내 언어를 바꿔 다시 띄운 새 엔진의 요청은 그대로 둔다(같이 지웠더니 새 엔진 답을 못 받았다).
        lock (lk)
        {
            List<int> mine = new List<int>();
            foreach (KeyValuePair<int, Process> o in owner) if (o.Value == p) mine.Add(o.Key);
            foreach (int id in mine)
            {
                TaskCompletionSource<Dictionary<string, object>> t;
                if (waiting.TryGetValue(id, out t)) t.TrySetException(new Exception("엔진이 꺼졌습니다"));
                waiting.Remove(id);
                owner.Remove(id);
            }
        }
    }

    // 성공하면 (결과, 방식), 실패하면 예외. 엔진은 스크립트 새 판이 올라오면 스스로 끝나므로(engine.js),
    // 그 틈에 걸린 요청은 엔진을 다시 띄워 한 번 더 보낸다.
    public string[] Call(string op, string lang, string text, int timeoutMs)
    {
        try { return CallOnce(op, lang, text, timeoutMs); }
        catch (Exception e)
        {
            if (!(e is IOException || e.Message == "엔진이 꺼졌습니다" || (e is AggregateException && e.InnerException != null && e.InnerException.Message == "엔진이 꺼졌습니다"))) throw;
            Log.Write("엔진 다시 띄워 한 번 더: " + e.Message);
            return CallOnce(op, lang, text, timeoutMs);
        }
    }

    string[] CallOnce(string op, string lang, string text, int timeoutMs)
    {
        TaskCompletionSource<Dictionary<string, object>> t = new TaskCompletionSource<Dictionary<string, object>>();
        lock (lk)
        {
            if (proc == null || proc.HasExited) Start();
            int id = ++nextId;
            waiting[id] = t;
            owner[id] = proc;
            Dictionary<string, object> req = new Dictionary<string, object>();
            req["id"] = id;
            req["op"] = op;
            req["lang"] = lang;
            req["text"] = text;
            stdin.WriteLine(json.Serialize(req));
        }
        if (!t.Task.Wait(timeoutMs)) throw new Exception("번역이 너무 오래 걸립니다");
        Dictionary<string, object> d = t.Task.Result;
        if (!(d.ContainsKey("ok") && d["ok"] is bool && (bool)d["ok"])) throw new Exception(d.ContainsKey("err") ? d["err"].ToString() : "번역 실패");
        return new string[] { d["out"].ToString(), d.ContainsKey("via") ? d["via"].ToString() : "" };
    }

    // 끄기: 하던 번역은 마치고 끝난다(engine.js). 지금 엔진을 떼어 내 다음 요청은 바로 새 엔진으로 간다 — 예전에는 닫는
    // 동안 들어온 자막 요청이 닫힌 입력에 쓰려다 '닫힌 TextWriter' 로 실패했다(2026-11-05, 내 언어를 바꿀 때).
    public void Stop()
    {
        Process p;
        StreamWriter s;
        lock (lk)
        {
            p = proc;
            s = stdin;
            proc = null;
            stdin = null;
        }
        try { if (s != null) s.Close(); } catch { }
        try { if (p != null && !p.HasExited && !p.WaitForExit(1500)) p.Kill(); } catch { }
    }
}

// 포커스를 빼앗지 않는 맨 위 창(막대·알림). WinForms 의 TopMost·Show() 는 창을 앞 창으로 만든다 —
// 보낸 뒤 알림이 LINE 의 앞 창 자리를 6초 동안 가져가 말풍선 읽기가 멈췄다(2026-10-24). 그래서 맨 위는
// 만들 때의 WS_EX_TOPMOST 로만 두고, 띄우기는 SWP_NOACTIVATE 로 한다.
class FloatForm : Form
{
    public FloatForm()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
        DoubleBuffered = true;
    }

    // ShowWindow 로 띄워야 WinForms 의 Visible 도 따라온다(Hide 가 먹게).
    public void ShowAt(Rectangle r)
    {
        Native.SetWindowPos(Handle, Native.HWND_TOPMOST, r.X, r.Y, r.Width, r.Height, Native.SWP_NOACTIVATE);
        if (!Visible) Native.ShowWindow(Handle, Native.SW_SHOWNOACTIVATE);
    }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams
    {
        get
        {
            CreateParams cp = base.CreateParams;
            cp.ExStyle |= Native.WS_EX_TOPMOST | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE;
            return cp;
        }
    }
    protected override void WndProc(ref Message m)
    {
        if (m.Msg == Native.WM_MOUSEACTIVATE) { m.Result = (IntPtr)Native.MA_NOACTIVATE; return; }
        base.WndProc(ref m);
    }
}

// LINE 입력칸 바로 위 오른쪽에 붙는 언어 막대. 고른 칸을 다시 누르면 끈다.
class LangBar : FloatForm
{
    // 원격 설정(config.json 의 languages)에서 — 언어를 더하거나 바꿀 때 이 코드는 고치지 않는다(바뀐 목록은 다음에
    // 켤 때부터). 번역은 엔진(스크립트)이 같은 목록·언어별 용어집으로 한다.
    static readonly string[][] BaseLangs = RemoteConfig.Languages();
    static string[][] myLangs;
    static string myLangsFor;
    // 막대에 보일 목록. 내 언어가 한국어가 아니면 한국어(KO)를 넣고 내 언어 자신은 뺀다(웹의 myTypeLangs 와 같다 —
    // 사용자 2026-11-05: 다른 언어로 바꾸면 언어 목록에 한국이 없다). 차례는 칸 글자의 가나다·ABC 순(웹의 langsInOrder 와 같다) —
    // 어느 언어도 앞세우지 않는다(사용자 2026-12-23: 30개 언어는 모두 평등).
    public static string[][] Langs
    {
        get
        {
            string c = MyLang.Code;
            if (myLangsFor != c && c == "ko")
            {
                myLangs = InOrder(BaseLangs, l => l[1]);
                myLangsFor = c;
            }
            if (myLangsFor != c)
            {
                // 내 언어 자신만 뺀다. 중국어 간체(zh)·번체(zh-TW)는 서로 남긴다 — 전에는 앞 두 글자(zh)로도 빼서 번체
                // 사용자에게 간체 칸이 없었다. 지역 없는 칸만 있는 언어면(zh-CN 에 zh) 그 칸을 뺀다(웹의 myTypeLangs 와 같다).
                string c2 = c.Split('-')[0];
                bool exact = Array.Exists(BaseLangs, x => x[0] == c);
                List<string[]> l = new List<string[]> { new[] { "ko", "한", "한국어" } };
                foreach (string[] x in BaseLangs) if (x[0] != c && !(x[0] == c2 && !exact)) l.Add(x);
                myLangs = InOrder(l, Label);
                myLangsFor = c;
            }
            return myLangs;
        }
    }
    // 보이는 글자의 가나다·ABC 순으로(내 언어의 차례대로).
    public static string[][] InOrder(IEnumerable<string[]> list, Func<string[], string> shown)
    {
        System.Globalization.CultureInfo by;
        try { by = new System.Globalization.CultureInfo(MyLang.Code); }
        catch (System.Globalization.CultureNotFoundException) { by = System.Globalization.CultureInfo.InvariantCulture; }
        List<string[]> l = new List<string[]>(list);
        l.Sort((a, b) => string.Compare(shown(a), shown(b), by, System.Globalization.CompareOptions.None));
        return l.ToArray();
    }
    const int CellW = 26, CellH = 22, Gap = 5, BothW = 34;
    // 한 줄에 이만큼까지, 넘치면 줄을 더한다. 2026-11-03 사용자가 쓰는 사람이 많은 언어 20개를 넣어 22개가 됐다 —
    // 한 줄이면 600px 가 넘었다.
    const int MaxCols = 12;
    // 평소에는 '번역' 단추 하나(웹의 입력 언어 막대와 같게). 사용자(2026-11-04): 22개 칸이 입력칸 위 오른쪽에 늘 떠 있어
    // 내가 보낸 말풍선을 가렸다. 단추를 누르면 언어 칸이 단추 왼쪽 위로 펼쳐지고, 언어를 고르거나 단추를 다시 누르면 접힌다.
    public const int PillW = 76, PillH = 24;
    const int PillHit = -2;
    static int Cols { get { return Math.Min(Langs.Length, MaxCols); } }
    static int Rows { get { return (Langs.Length + Cols - 1) / Cols; } }
    static int GridW { get { return CellW * Cols + Gap + BothW + 2; } }
    static int GridH { get { return Rows * (CellH + 1) + 1; } }
    readonly Font font = new Font("Malgun Gothic", 9f, FontStyle.Bold);
    readonly ToolTip tip = new ToolTip();
    public bool Busy;
    public bool Expanded { get; private set; }
    int hover = -1;

    public LangBar()
    {
        BackColor = Color.FromArgb(200, 200, 205);
        Relayout();
        tip.ShowAlways = true;
        RefreshText();
    }

    // 내 언어가 바뀌었거나 옮긴 글이 왔을 때(MyLang.Changed).
    public void RefreshText()
    {
        Relayout(); // 언어 수가 바뀌었을 수 있다(한국어를 넣고 내 언어를 뺀다)
        tip.SetToolTip(this, MyLang.Ko
            ? "번역: 누르면 언어 칸이 펼쳐집니다. 언어를 고르면 LINE 에서 한국어를 쓰고 Enter 한 번에 그 언어로 바꿔 보냅니다.\n고른 칸을 다시 누르면 끕니다(한국어 그대로 보냄).\n+한: 바꾼 말 아래에 한국어 원문도 같이 보냅니다."
            : MyLang.T("번역: 누르면 언어 칸이 펼쳐집니다. 언어를 고르면 LINE 에서 내 언어로 쓰고 Enter 한 번에 그 언어로 바꿔 보냅니다.")
                + "\n" + MyLang.T("고른 칸을 다시 누르면 끕니다.")
                + "\n" + BothLabel + ": " + MyLang.T("바꾼 말 아래 원문도 같이 보내기"));
        Invalidate();
    }

    // 칸 글자: 한국어면 '태·미·중', 다른 언어면 'TH·EN·ZH'(한국어 줄임말은 다른 나라 사람이 못 읽는다).
    // 한국어가 아니면 언어 코드. 지역이 붙은 코드는 3글자로(zh-TW → ZHT — 웹의 langLabel 과 같다; 'ZH-TW' 는 칸을 넘쳤다).
    public static string Label(string[] l)
    {
        if (MyLang.Ko) return l[1];
        string[] p = l[0].Split('-');
        return (p.Length > 1 && p[1].Length > 0 ? p[0] + p[1][0] : p[0]).ToUpperInvariant();
    }
    // 원문도 같이 보내기 칸: '+한' 또는 '+EN' 처럼 내 언어 코드.
    public static string BothLabel { get { return MyLang.Ko ? "+한" : "+" + MyLang.Code.Split('-')[0].ToUpperInvariant(); } }

    public void SetExpanded(bool on)
    {
        if (on == Expanded) return;
        Point corner = new Point(Right, Bottom); // 단추(오른쪽 아래)가 제자리에 있게 — 다음 PlaceBar(0.15초)를 기다리지 않는다
        Expanded = on;
        hover = -1;
        Relayout();
        if (Visible) ShowAt(new Rectangle(corner.X - Width, corner.Y - Height, Width, Height));
        Invalidate();
    }

    void Relayout() { ClientSize = Expanded ? new Size(GridW + Gap + PillW, Math.Max(GridH, PillH)) : new Size(PillW, PillH); }

    // '번역' 단추는 늘 창의 오른쪽 아래 — 펼쳐도 같은 자리에 남아(PlaceBar 가 오른쪽 아래를 맞춘다) 다시 누르면 접힌다.
    Rectangle PillRect { get { return new Rectangle(ClientSize.Width - PillW, ClientSize.Height - PillH, PillW, PillH); } }

    static Rectangle CellRect(int i) { return new Rectangle(1 + i % Cols * CellW, 1 + i / Cols * (CellH + 1), CellW - 1, CellH); }

    // 마지막 칸(+한) = 바꾼 말과 한국어 원문을 같이 보내기. 줄이 여럿이면 세로로 길게.
    Rectangle BothRect { get { return new Rectangle(1 + CellW * Cols + Gap, 1, BothW - 1, Rows * (CellH + 1) - 1); } }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        TextFormatFlags tf = TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding;
        string onLabel = "";
        for (int i = 0; i < Langs.Length; i++) if (Langs[i][0] == App.Lang) onLabel = Label(Langs[i]);
        if (Expanded)
        {
            for (int i = 0; i < Langs.Length; i++)
            {
                Rectangle r = CellRect(i);
                bool on = Langs[i][0] == App.Lang;
                Color bg = on ? (Busy ? Color.FromArgb(255, 152, 0) : Color.FromArgb(6, 199, 85)) : (i == hover ? Color.FromArgb(225, 228, 232) : Color.FromArgb(246, 247, 249));
                using (SolidBrush b = new SolidBrush(bg)) g.FillRectangle(b, r);
                TextRenderer.DrawText(g, Label(Langs[i]), font, r, on ? Color.White : Color.FromArgb(70, 70, 75), tf);
            }
            using (SolidBrush gap = new SolidBrush(Color.FromArgb(120, 120, 128)))
                g.FillRectangle(gap, 1 + CellW * Cols - 1, 0, Gap + 1, GridH);
            Rectangle br = BothRect;
            Color bbg = App.Both ? Color.FromArgb(33, 118, 255) : (hover == Langs.Length ? Color.FromArgb(225, 228, 232) : Color.FromArgb(246, 247, 249));
            using (SolidBrush b = new SolidBrush(bbg)) g.FillRectangle(b, br);
            TextRenderer.DrawText(g, BothLabel, font, br, App.Both ? Color.White : Color.FromArgb(70, 70, 75), tf);
        }
        // '번역' 단추: 고른 언어가 있으면 '번역·태'(초록, 바꾸는 중이면 주황), +한 이 켜져 있으면 끝에 '+한'.
        Rectangle pr = PillRect;
        bool lang = onLabel.Length > 0;
        Color pbg = lang ? (Busy ? Color.FromArgb(255, 152, 0) : Color.FromArgb(6, 199, 85)) : (hover == PillHit || Expanded ? Color.FromArgb(225, 228, 232) : Color.FromArgb(246, 247, 249));
        using (SolidBrush b = new SolidBrush(pbg)) g.FillRectangle(b, pr);
        using (Pen p = new Pen(Color.FromArgb(150, 150, 158))) g.DrawRectangle(p, pr.X, pr.Y, pr.Width - 1, pr.Height - 1);
        // 다른 언어면 '번역' 대신 ⇄ — 옮긴 낱말('Translate')은 76px 단추에 언어·+EN 과 같이 들어가지 않는다.
        string word = MyLang.Ko ? "번역" : "⇄";
        string text = (lang ? word + "·" + onLabel : word) + (App.Both ? " " + BothLabel : "");
        TextRenderer.DrawText(g, text, font, pr, lang ? Color.White : Color.FromArgb(50, 50, 55), tf | TextFormatFlags.EndEllipsis);
    }

    int CellAt(Point p)
    {
        if (PillRect.Contains(p)) return PillHit;
        if (!Expanded) return -1;
        if (BothRect.Contains(p)) return Langs.Length;
        if (p.X < 1 || p.Y < 1 || p.Y >= GridH) return -1;
        int col = (p.X - 1) / CellW, row = (p.Y - 1) / (CellH + 1), i = row * Cols + col;
        return col < Cols && i < Langs.Length ? i : -1;
    }

    protected override void OnMouseMove(MouseEventArgs e) { int h = CellAt(e.Location); if (h != hover) { hover = h; Invalidate(); } }
    protected override void OnMouseLeave(EventArgs e) { hover = -1; Invalidate(); }
    protected override void OnMouseDown(MouseEventArgs e)
    {
        int i = CellAt(e.Location);
        if (e.Button != MouseButtons.Left) return;
        if (i == PillHit) { SetExpanded(!Expanded); return; }
        if (i < 0) return;
        if (i == Langs.Length) { App.SetBoth(!App.Both); return; } // +한 은 고른 뒤에도 펼친 채로(언어도 고를 수 있게)
        App.SetLang(Langs[i][0] == App.Lang ? "" : Langs[i][0]);
        SetExpanded(false);
    }
}

// 짧게 떴다 사라지는 알림. 클릭하면 닫힌다.
class Note : FloatForm
{
    readonly System.Windows.Forms.Timer hide = new System.Windows.Forms.Timer();
    readonly Font small = new Font("Malgun Gothic", 9f);
    readonly Font big = new Font("Malgun Gothic", 11f, FontStyle.Bold);
    string top = "", main = "";
    Color edge = Color.FromArgb(6, 199, 85);
    const int Pad = 10, MaxW = 440;

    public Note()
    {
        BackColor = Color.White;
        hide.Tick += delegate { hide.Stop(); Hide(); };
    }

    // at: 알림을 붙일 점. above 면 그 점 위로, 아니면 아래로 띄운다.
    public void Pop(string topLine, string mainText, Point at, bool above, bool error, int ms)
    {
        top = topLine ?? "";
        main = mainText ?? "";
        edge = error ? Color.FromArgb(229, 57, 53) : Color.FromArgb(6, 199, 85);
        TextFormatFlags f = TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix;
        Size s1 = top.Length > 0 ? TextRenderer.MeasureText(top, small, new Size(MaxW, 0), f) : Size.Empty;
        Size s2 = TextRenderer.MeasureText(main, big, new Size(MaxW, 0), f);
        int w = Math.Max(s1.Width, s2.Width) + Pad * 2 + 4;
        int h = s1.Height + (top.Length > 0 ? 4 : 0) + s2.Height + Pad * 2;
        Rectangle wa = Screen.FromPoint(at).WorkingArea;
        int x = Math.Max(wa.Left, Math.Min(at.X, wa.Right - w));
        int y = above ? at.Y - h - 6 : at.Y + 18;
        if (y < wa.Top) y = at.Y + 18;
        if (y + h > wa.Bottom) y = Math.Max(wa.Top, at.Y - h - 6);
        ShowAt(new Rectangle(x, y, w, h));
        Invalidate();
        hide.Stop();
        hide.Interval = ms;
        hide.Start();
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        using (Pen p = new Pen(edge, 2)) g.DrawRectangle(p, 1, 1, Width - 2, Height - 2);
        TextFormatFlags f = TextFormatFlags.WordBreak | TextFormatFlags.NoPrefix;
        int y = Pad;
        if (top.Length > 0)
        {
            Size s1 = TextRenderer.MeasureText(top, small, new Size(MaxW, 0), f);
            TextRenderer.DrawText(g, top, small, new Rectangle(Pad + 2, y, MaxW, s1.Height), Color.FromArgb(110, 110, 115), f);
            y += s1.Height + 4;
        }
        TextRenderer.DrawText(g, main, big, new Rectangle(Pad + 2, y, MaxW, Height - y), Color.FromArgb(25, 25, 28), f);
    }

    protected override void OnMouseDown(MouseEventArgs e) { hide.Stop(); Hide(); }
}

// 대화창의 한 줄(말풍선 하나). 좌표는 화면 기준.
class Bubble
{
    public Rectangle Row, Box;
    public bool Mine;
    public int InkLeft, InkRight; // 줄 안에서 글자·시각·말풍선이 차지한 왼쪽·오른쪽 끝
    public string Hash;
    public Color Fill, Bg;
}

// 말풍선 하나를 읽고 옮긴 결과. 같은 말풍선(같은 그림)은 다시 읽지 않는다.
class Msg
{
    public bool Done;
    public string Thai = "", Ko = "", Mark = "";
    public DateTime FailedAt = DateTime.MinValue;
}

// 말풍선에 붙일 한국어. Avail 은 말풍선 옆의 비어 있는 자리, Drawn 은 실제로 그린 자리(그릴 때 정한다).
// Box·Fill·MaxBottom: 원래 말풍선 자리와 색, 아래로 늘릴 수 있는 끝(다음 말풍선 위) — 말풍선을 같은 색으로 다시 그려
// 원래 말 아래 줄에 한국어를 넣는다('+한' 으로 보낸 말과 같은 모양).
class Label
{
    public Rectangle Avail, Hover, Drawn, Box;
    public int MaxBottom;
    public Color Fill;
    public string Text, Thai, Ko;
    public bool Mine, Cut;
}

// LINE 대화창 위에 겹치는 투명 창. 마우스는 그대로 LINE 으로 지나간다. LINE 창에 딸려 있어(owner)
// 다른 창이 LINE 을 덮으면 같이 덮이고, LINE 을 내리면 같이 숨는다.
class Overlay : Form
{
    IntPtr owner = IntPtr.Zero;
    bool topmost;
    readonly Font font = new Font("Malgun Gothic", 9f);
    readonly Font small = new Font("Malgun Gothic", 8f);
    public List<Label> Labels = new List<Label>();
    string lastKey = "";
    // 다시 그린 말풍선의 글씨 크기(pt). 큰 것부터 넣어 보고 안 들어가면 줄인다. 태국어는 Tahoma(맑은 고딕에는 태국 글자가 없다).
    static readonly float[] BubbleSizes = { 9.5f, 9f, 8.5f, 8f, 7.5f };

    public Overlay()
    {
        FormBorderStyle = FormBorderStyle.None;
        ShowInTaskbar = false;
        StartPosition = FormStartPosition.Manual;
    }
    protected override bool ShowWithoutActivation { get { return true; } }
    protected override CreateParams CreateParams
    {
        get
        {
            CreateParams cp = base.CreateParams;
            cp.ExStyle |= Native.WS_EX_LAYERED | Native.WS_EX_TRANSPARENT | Native.WS_EX_TOOLWINDOW | Native.WS_EX_NOACTIVATE;
            return cp;
        }
    }

    public void Set(IntPtr win, Rectangle bounds, List<Label> labels, bool dark, bool canShow)
    {
        if (labels == null || labels.Count == 0 || bounds.Width < 10 || bounds.Height < 10)
        {
            if (Visible) Hide();
            Labels = new List<Label>();
            lastKey = "";
            return;
        }
        StringBuilder key = new StringBuilder(bounds.ToString()).Append(dark);
        foreach (Label l in labels) key.Append('|').Append(l.Avail).Append(l.Text);
        if (Visible && key.ToString() == lastKey) return;
        if (owner != win)
        {
            owner = win;
            Native.SetWindowLongPtr(Handle, Native.GWLP_HWNDPARENT, win);
        }
        Labels = labels;
        lastKey = key.ToString();
        bool shown = !Visible;
        if (!Visible) Native.ShowWindow(Handle, Native.SW_SHOWNOACTIVATE);
        // LINE 을 '항상 위' 로 두면 딸린 창도 맨 위여야 LINE 밑에 깔리지 않는다.
        bool top = (Native.GetWindowLongPtr(win, Native.GWL_EXSTYLE).ToInt64() & Native.WS_EX_TOPMOST) != 0;
        if (top != topmost)
        {
            topmost = top;
            Native.SetWindowPos(Handle, top ? Native.HWND_TOPMOST : Native.HWND_NOTOPMOST, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
            shown = true;
        }
        if (shown && !top) PlaceAbove(win);
        Render(bounds, dark);
    }

    // 새로 띄운 창은 모든 창 맨 위로 온다. LINE 바로 위 칸으로 내린다 — LINE 을 덮은 다른 창보다는 아래.
    // 그 뒤로는 LINE 에 딸린 창이라 LINE 과 같이 오르내린다.
    void PlaceAbove(IntPtr win)
    {
        IntPtr above = Native.GetWindow(win, 3); // GW_HWNDPREV
        while (above != IntPtr.Zero && (above == Handle || !Native.IsWindowVisible(above)
            || (Native.GetWindowLongPtr(above, Native.GWL_EXSTYLE).ToInt64() & Native.WS_EX_TOPMOST) != 0))
            above = Native.GetWindow(above, 3);
        Native.SetWindowPos(Handle, above, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE); // above 가 없으면 0 = 맨 위
    }

    void Render(Rectangle bounds, bool dark)
    {
        Color bg = dark ? Color.FromArgb(242, 50, 54, 60) : Color.FromArgb(245, 255, 252, 226);
        Color fg = dark ? Color.FromArgb(236, 238, 241) : Color.FromArgb(28, 28, 30);
        Color accent = Color.FromArgb(6, 199, 85);
        using (Bitmap bmp = new Bitmap(bounds.Width, bounds.Height, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
        {
            using (Graphics g = Graphics.FromImage(bmp))
            {
                g.Clear(Color.Transparent);
                g.SmoothingMode = System.Drawing.Drawing2D.SmoothingMode.AntiAlias;
                g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
                foreach (Label l in Labels)
                {
                    if (l.Box.IsEmpty) DrawLabel(g, l, bounds, bg, fg, accent);
                    else DrawBubble(g, l, bounds);
                }
            }
            App.DebugOverlay(bmp, bounds, Handle);
            IntPtr screen = Native.GetDC(IntPtr.Zero);
            IntPtr mem = Native.CreateCompatibleDC(screen);
            IntPtr hbmp = bmp.GetHbitmap(Color.FromArgb(0));
            IntPtr old = Native.SelectObject(mem, hbmp);
            Native.POINT pt = new Native.POINT { X = bounds.X, Y = bounds.Y };
            Native.SIZE sz = new Native.SIZE { W = bounds.Width, H = bounds.Height };
            Native.POINT src = new Native.POINT();
            Native.BLENDFUNCTION bf = new Native.BLENDFUNCTION { BlendOp = 0, BlendFlags = 0, SourceConstantAlpha = 255, AlphaFormat = 1 };
            if (!Native.UpdateLayeredWindow(Handle, screen, ref pt, ref sz, mem, ref src, 0, ref bf, Native.ULW_ALPHA))
                Log.Write("겹침 창 그리기 실패: " + Marshal.GetLastWin32Error());
            Native.SelectObject(mem, old);
            Native.DeleteObject(hbmp);
            Native.DeleteDC(mem);
            Native.ReleaseDC(IntPtr.Zero, screen);
        }
    }

    // 빈 자리에 맞게 줄을 바꾼다. 안 들어가면 작은 글씨로, 그래도 넘치면 잘라 '…' 를 달고 마우스를 올리면 다 보여 준다.
    void DrawLabel(Graphics g, Label l, Rectangle bounds, Color bg, Color fg, Color accent)
    {
        Rectangle a = l.Avail;
        a.Offset(-bounds.X, -bounds.Y);
        const int padX = 7, padY = 3, bar = 3;
        l.Cut = false;
        if (a.Width < 56)
        {
            // 자리가 거의 없다 — 작은 '한' 표시만. 말풍선에 마우스를 올리면 뜻이 뜬다.
            l.Cut = true;
            if (a.Width < 20) { l.Drawn = Rectangle.Empty; return; }
            Rectangle dot = new Rectangle(l.Mine ? a.Right - 18 : a.Left, a.Top + 2, 18, 18);
            using (SolidBrush b = new SolidBrush(accent)) g.FillEllipse(b, dot);
            TextRenderer.DrawText(g, "한", small, dot, Color.White, TextFormatFlags.HorizontalCenter | TextFormatFlags.VerticalCenter | TextFormatFlags.NoPadding);
            l.Drawn = new Rectangle(dot.X + bounds.X, dot.Y + bounds.Y, dot.Width, dot.Height);
            return;
        }
        int textW = a.Width - padX * 2 - bar;
        Font f = font;
        SizeF need = g.MeasureString(l.Text, f, textW);
        if (need.Height > a.Height - padY * 2)
        {
            f = small;
            need = g.MeasureString(l.Text, f, textW);
        }
        int lineH = (int)Math.Ceiling(f.GetHeight(g));
        int maxH = Math.Max(lineH, a.Height - padY * 2);
        if (need.Height > maxH + 1)
        {
            l.Cut = true;
            need.Height = (maxH / lineH) * lineH;
        }
        int w = (int)Math.Ceiling(need.Width) + padX * 2 + bar + 2;
        int h = (int)Math.Ceiling(need.Height) + padY * 2;
        Rectangle r = new Rectangle(l.Mine ? a.Right - w : a.Left, a.Top, w, h);
        using (System.Drawing.Drawing2D.GraphicsPath p = Rounded(r, 6))
        using (SolidBrush b = new SolidBrush(bg)) g.FillPath(b, p);
        using (SolidBrush b = new SolidBrush(accent))
            g.FillRectangle(b, l.Mine ? r.Right - bar - 1 : r.Left + 1, r.Top + 4, bar, Math.Max(4, r.Height - 8));
        StringFormat sf = new StringFormat { Trimming = StringTrimming.EllipsisWord };
        RectangleF tr = new RectangleF(r.Left + padX + (l.Mine ? 0 : bar), r.Top + padY, textW + 2, (float)need.Height + 1);
        using (SolidBrush b = new SolidBrush(fg)) g.DrawString(l.Text, f, b, tr, sf);
        l.Drawn = new Rectangle(r.X + bounds.X, r.Y + bounds.Y, r.Width, r.Height);
    }

    // 말풍선을 같은 색으로 다시 그려 첫 줄에 원래 말, 다음 줄에 한국어 — '+한' 으로 보낸 말과 같은 모양(사용자 2026-11-04:
    // 말풍선 옆 어두운 딱지 대신 이렇게). LINE 말풍선 안에는 글을 넣을 수 없어 그 위에 덧그린다. 넓이는 말풍선 옆 빈자리
    // (Avail — 상대는 오른쪽, 나는 왼쪽)까지, 높이는 다음 말풍선 위(MaxBottom)까지만 늘린다. 그래도 넘치면 작은 글씨로,
    // 끝까지 안 들어가면 '…' — 마우스를 올리면 다 보여 준다(HoverLabels).
    void DrawBubble(Graphics g, Label l, Rectangle bounds)
    {
        Rectangle box = l.Box;
        box.Offset(-bounds.X, -bounds.Y);
        int outerL = l.Mine ? Math.Min(box.Left, l.Avail.Left - bounds.X) : box.Left;
        int outerR = l.Mine ? box.Right : Math.Max(box.Right, l.Avail.Right - bounds.X);
        int maxH = Math.Max(box.Height, l.MaxBottom - bounds.Y - box.Top);
        const int padX = 10, padY = 5, gapY = 2;
        // 색은 화면에서 읽은 그 말풍선 색 그대로(상대 회색, 나 초록). 글자색도 '+한' 처럼 두 줄 같게 — 밝은 말풍선엔 검정, 어두운 데엔 흰색.
        Color ink = Chat.Luma(l.Fill) >= 150 ? Color.FromArgb(25, 25, 28) : Color.FromArgb(242, 242, 245);
        Color koInk = ink;
        StringFormat sf = new StringFormat { Trimming = StringTrimming.EllipsisWord };
        string th = l.Thai ?? "", ko = l.Ko ?? "";
        Font fTh = null, fKo = null;
        int w = 0, hTh = 0, hKo = 0;
        List<string> koRows = null;
        l.Cut = false;
        // 먼저 원래 넓이 안에서(줄을 바꾸고 글씨를 조금 줄여) — 옆으로 넓히면 말풍선 옆의 보낸 시각을 덮는다. 그래도 안 들어가면
        // 옆 빈자리까지 넓힌다(큰 글씨부터 다시).
        int tries = 3 + BubbleSizes.Length;
        for (int t = 0; t < tries; t++)
        {
            bool widen = t >= 3;
            float size = BubbleSizes[widen ? t - 3 : t];
            if (fTh != null) { fTh.Dispose(); fKo.Dispose(); }
            fTh = new Font("Tahoma", size);
            fKo = new Font(MyLang.Ko ? "Malgun Gothic" : "Segoe UI", size);
            // 넓힐 때는 한 줄로 쓸 만큼 — 원래 말풍선보다 좁아지지 않게, 옆 빈자리보다 넓어지지 않게.
            int one = (int)Math.Ceiling(Math.Max(g.MeasureString(th, fTh).Width, g.MeasureString(ko, fKo).Width)) + padX * 2;
            w = widen ? Math.Max(box.Width, Math.Min(one, outerR - outerL)) : box.Width;
            int textW = w - padX * 2;
            hTh = (int)Math.Ceiling(g.MeasureString(th, fTh, textW).Height);
            koRows = WrapWords(g, ko, fKo, textW);
            int koLine = (int)Math.Ceiling(fKo.GetHeight(g));
            hKo = koRows.Count * koLine;
            if (hTh + gapY + hKo + padY * 2 <= maxH) break;
            if (t == tries - 1)
            {
                // 가장 작은 글씨로도 넘친다 — 태국어는 한 줄, 한국어는 남은 높이에 들어가는 줄까지만 쓰고 끝에 '…'.
                l.Cut = true;
                hTh = Math.Min(hTh, (int)Math.Ceiling(fTh.GetHeight(g)));
                int fit = Math.Max(1, (maxH - padY * 2 - gapY - hTh) / koLine);
                if (koRows.Count > fit)
                {
                    koRows = koRows.GetRange(0, fit);
                    koRows[fit - 1] = koRows[fit - 1] + "…";
                }
                hKo = koRows.Count * koLine;
            }
        }
        int h = Math.Max(box.Height, Math.Min(maxH, hTh + gapY + hKo + padY * 2));
        Rectangle r = new Rectangle(l.Mine ? box.Right - w : box.Left, box.Top, w, h);
        using (System.Drawing.Drawing2D.GraphicsPath p = Rounded(r, Math.Min(12, h / 2)))
        using (SolidBrush b = new SolidBrush(Color.FromArgb(255, l.Fill))) g.FillPath(b, p);
        int y = r.Top + Math.Max(padY, (h - hTh - gapY - hKo) / 2);
        using (SolidBrush b = new SolidBrush(ink)) g.DrawString(th, fTh, b, new RectangleF(r.Left + padX, y, w - padX * 2 + 2, hTh), sf);
        StringFormat one1 = new StringFormat(StringFormatFlags.NoWrap) { Trimming = StringTrimming.EllipsisCharacter };
        int ky = y + hTh + gapY, kh = (int)Math.Ceiling(fKo.GetHeight(g));
        using (SolidBrush b = new SolidBrush(koInk))
            foreach (string row in koRows)
            {
                g.DrawString(row, fKo, b, new RectangleF(r.Left + padX, ky, w - padX * 2 + 2, kh + 1), one1);
                ky += kh;
            }
        fTh.Dispose();
        fKo.Dispose();
        l.Drawn = new Rectangle(r.X + bounds.X, r.Y + bounds.Y, r.Width, r.Height);
    }

    // 띄어쓰기에서 줄을 바꾼다 — 그리기 기본은 한글을 글자마다 끊어 '할아버 / 지.' 가 됐다. 넓이보다 긴 낱말 하나는 그 줄을 넘치게
    // 두고 그릴 때 '…' 로 줄인다.
    static List<string> WrapWords(Graphics g, string text, Font f, int width)
    {
        List<string> rows = new List<string>();
        string cur = "";
        foreach (string word in text.Split(' '))
        {
            if (word.Length == 0) continue;
            string t = cur.Length == 0 ? word : cur + " " + word;
            if (cur.Length == 0 || g.MeasureString(t, f).Width <= width) cur = t;
            else
            {
                rows.Add(cur);
                cur = word;
            }
        }
        if (cur.Length > 0 || rows.Count == 0) rows.Add(cur);
        return rows;
    }

    static System.Drawing.Drawing2D.GraphicsPath Rounded(Rectangle r, int rad)
    {
        System.Drawing.Drawing2D.GraphicsPath p = new System.Drawing.Drawing2D.GraphicsPath();
        int d = rad * 2;
        p.AddArc(r.Left, r.Top, d, d, 180, 90);
        p.AddArc(r.Right - d, r.Top, d, d, 270, 90);
        p.AddArc(r.Right - d, r.Bottom - d, d, d, 0, 90);
        p.AddArc(r.Left, r.Bottom - d, d, d, 90, 90);
        p.CloseFigure();
        return p;
    }
}

// LINE 에서 복사한 글자를 본다.
class ClipWatcher : NativeWindow
{
    public event Action Changed;
    public ClipWatcher() { CreateHandle(new CreateParams()); Native.AddClipboardFormatListener(Handle); }
    protected override void WndProc(ref Message m)
    {
        if (m.Msg == Native.WM_CLIPBOARDUPDATE && Changed != null) Changed();
        base.WndProc(ref m);
    }
}

// LINE 창 그림에서 말풍선을 찾는다. 색은 정해 두지 않는다(밝은·어두운 테마, 내 초록·상대 회색 모두).
// 한 줄 안에서 바탕색과 다른 칸이 세로로 많이 찬 기둥들 = 말풍선 후보. 그 안을 한 색이 거의 채우면 말풍선,
// 여러 색이면 사진·스티커·프로필이다. 가운데에 놓인 것은 날짜·안내 표시라 뺀다.
static class Chat
{
    static int R(int c) { return (c >> 16) & 255; }
    static int G(int c) { return (c >> 8) & 255; }
    static int B(int c) { return c & 255; }
    public static int Dist(int a, int b) { return Math.Abs(R(a) - R(b)) + Math.Abs(G(a) - G(b)) + Math.Abs(B(a) - B(b)); }
    public static int Luma(Color c) { return (c.R * 299 + c.G * 587 + c.B * 114) / 1000; }
    static int Quant(int c) { return ((R(c) >> 3) << 10) | ((G(c) >> 3) << 5) | (B(c) >> 3); }

    // 가장 흔한 색(비슷한 색은 묶어서). 대표로 그 묶음의 첫 픽셀을 돌려준다.
    static int Mode(IEnumerable<int> colors)
    {
        Dictionary<int, int> count = new Dictionary<int, int>();
        Dictionary<int, int> first = new Dictionary<int, int>();
        int best = -1, bestN = 0;
        foreach (int c in colors)
        {
            int q = Quant(c);
            int n;
            count.TryGetValue(q, out n);
            count[q] = ++n;
            if (!first.ContainsKey(q)) first[q] = c;
            if (n > bestN) { bestN = n; best = q; }
        }
        return best < 0 ? 0 : first[best];
    }

    const int InkDist = 40, FillDist = 30;

    public static Bubble Analyze(int[] px, int stride, Rectangle row)
    {
        int L = row.Left, T = row.Top, W = row.Width, H = row.Height;
        if (W < 100 || H < 16) return null;
        List<int> edge = new List<int>();
        for (int y = T; y < T + H; y++) { edge.Add(px[y * stride + L + 1]); edge.Add(px[y * stride + L + W - 2]); }
        int bg = Mode(edge);
        int y0 = T + 2, y1 = T + H - 2, span = y1 - y0;
        int[] ink = new int[W];
        int inkLeft = -1, inkRight = -1;
        for (int x = 0; x < W; x++)
        {
            int n = 0;
            for (int y = y0; y < y1; y++) if (Dist(px[y * stride + L + x], bg) > InkDist) n++;
            ink[x] = n;
            if (n > 0) { if (inkLeft < 0) inkLeft = x; inkRight = x; }
        }
        if (inkLeft < 0) return null;

        // 세로로 35% 넘게 찬 기둥을 잇는다(3픽셀 틈은 같은 덩어리).
        List<int[]> runs = new List<int[]>();
        int start = -1, lastOn = -10;
        for (int x = 0; x <= W; x++)
        {
            bool on = x < W && ink[x] >= span * 0.35;
            if (on)
            {
                if (start < 0 || x - lastOn > 4) { if (start >= 0) runs.Add(new int[] { start, lastOn + 1 }); start = x; }
                lastOn = x;
            }
        }
        if (start >= 0) runs.Add(new int[] { start, lastOn + 1 });

        int[] pick = null;
        int pickFill = 0;
        foreach (int[] run in runs)
        {
            int a = run[0], b = run[1], w = b - a;
            if (w < 16) continue;
            if (a < 24 && w <= 52) continue; // 프로필 사진
            double cx = (a + b) / 2.0;
            // 가운데 = 날짜·안내. 창 너비 60% 넘는 긴 말풍선은 가운데쯤 걸쳐도 말풍선이다(양옆 여백이 거의 같을 때만 안내)
            // — 두 줄 꽉 찬 내 말풍선을 날짜 딱지로 보고 건너뛰었다(2026-11-05).
            if (w < W * 0.6 ? Math.Abs(cx - W / 2.0) < W * 0.08 : Math.Abs(a - (W - b)) < 8) continue;
            List<int> inside = new List<int>();
            for (int y = y0; y < y1; y++)
                for (int x = a; x < b; x++)
                {
                    int c = px[y * stride + L + x];
                    if (Dist(c, bg) > InkDist) inside.Add(c);
                }
            if (inside.Count == 0) continue;
            int fill = Mode(inside);
            int same = 0;
            foreach (int c in inside) if (Dist(c, fill) < FillDist) same++;
            if (same < inside.Count * 0.55) continue; // 여러 색 = 사진·스티커
            if (pick == null || w > pick[1] - pick[0]) { pick = run; pickFill = fill; }
        }
        if (pick == null) return null;

        // 말풍선의 위아래: 기둥 폭의 절반 넘게 말풍선 색인 줄.
        int top = -1, bottom = -1;
        int pw = pick[1] - pick[0];
        for (int y = T; y < T + H; y++)
        {
            int n = 0;
            for (int x = pick[0]; x < pick[1]; x++) if (Dist(px[y * stride + L + x], pickFill) < FillDist) n++;
            if (n >= pw * 0.5) { if (top < 0) top = y; bottom = y + 1; }
        }
        if (top < 0 || bottom - top < 14) return null;

        Bubble bub = new Bubble();
        bub.Row = row;
        bub.Box = Rectangle.FromLTRB(L + pick[0], top, L + pick[1], bottom);
        bub.Mine = (pick[0] + pick[1]) / 2.0 > W / 2.0;
        bub.InkLeft = L + inkLeft;
        bub.InkRight = L + inkRight + 1;
        bub.Fill = Color.FromArgb(pickFill);
        bub.Bg = Color.FromArgb(bg);
        // 같은 말풍선인지: 말풍선 안 픽셀 그대로의 지문(FNV-1a). 위치는 넣지 않는다(스크롤해도 같은 말).
        ulong hsh = 14695981039346656037UL;
        for (int y = top; y < bottom; y++)
            for (int x = L + pick[0]; x < L + pick[1]; x++)
            {
                hsh ^= (uint)px[y * stride + x];
                hsh *= 1099511628211UL;
            }
        bub.Hash = hsh.ToString("x16") + (bub.Mine ? "m" : "p");
        return bub;
    }

    // 글자 읽기용 그림: 말풍선 안쪽만, 말풍선 색 = 흰색, 글자 = 검정, 4배와 3배 두 장(여백 포함).
    // 둘을 읽어 맞춰 본다 — 한 배율만 쓰면 가끔 얇은 윗모음이 빠졌다(3배: กินข้าว → กนขาว, 4배는 맞음).
    public static Bitmap[] PrepareOcr(int[] px, int stride, Rectangle box, Color fillColor, Color bgColor)
    {
        int fill = fillColor.ToArgb(), bg = bgColor.ToArgb();
        Rectangle r = Rectangle.FromLTRB(box.Left + 5, box.Top + 3, box.Right - 5, box.Bottom - 3);
        if (r.Width < 4 || r.Height < 4) r = box;
        // 밝기로 편다: 말풍선 색 = 흰색, 글자색(말풍선과 가장 다른 밝기, 2% 끝) = 검정. 내 초록 말풍선은 어두운 글자,
        // 어두운 테마의 상대 말풍선은 밝은 글자라 어느 쪽인지 먼저 본다. 색 거리로 펴 봤더니 실제 LINE 에서
        // 획이 흐리거나 뭉개져 태국어를 영어로 읽었다(2026-10-24). 밝기로 펴면 같은 그림을 바로 읽었다.
        int fillL = Luma(fillColor);
        List<int> ls = new List<int>();
        for (int y = r.Top; y < r.Bottom; y++)
            for (int x = r.Left; x < r.Right; x++) ls.Add(Luma(Color.FromArgb(px[y * stride + x])));
        ls.Sort();
        int lo = ls[(int)(ls.Count * 0.02)], hi = ls[Math.Min(ls.Count - 1, (int)(ls.Count * 0.98))];
        int textL = fillL - lo >= hi - fillL ? lo : hi;
        if (Math.Abs(fillL - textL) < 40) textL = fillL > 128 ? 0 : 255; // 글자가 거의 없다
        using (Bitmap gray = new Bitmap(r.Width, r.Height, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
        {
            for (int y = 0; y < r.Height; y++)
                for (int x = 0; x < r.Width; x++)
                {
                    int c = px[(r.Top + y) * stride + r.Left + x];
                    int v;
                    // 둥근 모서리 자리만 지운다. '바탕색이면 지우기' 로 했더니 어두운 테마에서 내 말풍선 글자색이
                    // 바탕색과 거의 같아 글자가 지워졌다.
                    bool corner = (x < 7 || x >= r.Width - 7) && (y < 5 || y >= r.Height - 5);
                    if (corner) v = 255;
                    else v =Math.Max(0, Math.Min(255, (Luma(Color.FromArgb(c)) - textL) * 255 / (fillL - textL)));
                    gray.SetPixel(x, y, Color.FromArgb(v, v, v));
                }
            if (App.Debugging)
                using (Bitmap raw = new Bitmap(r.Width, r.Height))
                {
                    for (int y = 0; y < r.Height; y++) for (int x = 0; x < r.Width; x++) raw.SetPixel(x, y, Color.FromArgb(px[(r.Top + y) * stride + r.Left + x]));
                    raw.Save(Path.Combine(Path.GetDirectoryName(Log.FilePath), "debug-raw-" + r.Top + ".png"));
                }
            return new Bitmap[] { Scale(gray, 4), Scale(gray, 3) };
        }
    }

    static Bitmap Scale(Bitmap gray, int k)
    {
        const int pad = 30;
        Bitmap big = new Bitmap(gray.Width * k + pad * 2, gray.Height * k + pad * 2);
        using (Graphics g = Graphics.FromImage(big))
        {
            g.Clear(Color.White);
            g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
            g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
            g.DrawImage(gray, pad, pad, gray.Width * k, gray.Height * k);
        }
        return big;
    }

    // 견주기용: 띄어쓰기·문장부호를 뺀다.
    public static string TextHash(string s)
    {
        ulong h = 14695981039346656037UL;
        foreach (char c in s) { h ^= c; h *= 1099511628211UL; }
        return h.ToString("x16");
    }

    public static string Norm(string s)
    {
        StringBuilder sb = new StringBuilder();
        foreach (char c in s) if (char.IsLetterOrDigit(c) || char.GetUnicodeCategory(c) == System.Globalization.UnicodeCategory.NonSpacingMark) sb.Append(c);
        return sb.ToString();
    }

    public static int Lev(string a, string b)
    {
        int[] prev = new int[b.Length + 1], cur = new int[b.Length + 1];
        for (int j = 0; j <= b.Length; j++) prev[j] = j;
        for (int i = 1; i <= a.Length; i++)
        {
            cur[0] = i;
            for (int j = 1; j <= b.Length; j++)
                cur[j] = Math.Min(Math.Min(prev[j] + 1, cur[j - 1] + 1), prev[j - 1] + (a[i - 1] == b[j - 1] ? 0 : 1));
            int[] t = prev; prev = cur; cur = t;
        }
        return prev[b.Length];
    }
}

static class App
{
    public static string Lang = "";
    public static bool Receive = true;
    // 바꾼 말 아래 한국어 원문도 같이 보내기(+한). 기본으로 켠다 — 사용자(2026-11-04): 내가 보낸 말은 말풍선 안에
    // 한국어가 함께 있는 쪽이 좋고, 말풍선 옆에 덧그린 한국어 딱지는 싫다(그래서 내 말풍선에는 딱지를 그리지 않는다).
    public static bool Both = true;
    public static bool ShowKorean = true; // 말풍선 옆에 한국어
    static string target = "LINE";
    static Overlay overlay;
    static string dir, dataDir, settingsFile;
    static Engine engine;
    static LangBar bar;
    static Note note;
    static NotifyIcon tray;
    static Control ui;
    static IntPtr barHwnd, noteHwnd; // 다른 스레드에서 Handle 을 만지지 않게 미리 받아 둔다
    static Native.HookProc hookProc;
    static IntPtr hook;
    static volatile bool busy;
    static bool swallowUp;
    static long ignoreClipUntil;
    static string lastClip;
    static DateTime lastClipAt;
    static readonly Dictionary<uint, bool> lineProcs = new Dictionary<uint, bool>();
    static readonly Regex Hangul = new Regex("[ㄱ-ㆎ가-힣]");
    static readonly Regex Thai = new Regex("[฀-๿]");

    // 입력칸 찾기는 다른 스레드에서 하고, 막대 자리만 여기 적는다.
    static readonly object posLock = new object();
    static Rectangle composerRect = Rectangle.Empty;
    static IntPtr composerWindow = IntPtr.Zero;
    static AutomationElement composerEl;
    static DateTime composerFoundAt = DateTime.MinValue;

    [STAThread]
    static void Main(string[] args)
    {
        string screenTest = null; // 시험용: --screen 프로그램이름 → 그 창을 바로 화면 번역
        for (int i = 0; i + 1 < args.Length; i++)
        {
            if (args[i] == "--target") target = args[i + 1];
            if (args[i] == "--screen") screenTest = args[i + 1];
        }
        // 크롬 '멀티 번역기' 확장이 켜기·끄기·상태를 물으러 부른 것 — 트레이 앱을 띄우지 않고 답만 한다(ChromeLink.cs).
        if (ChromeLink.IsHostCall(args)) { ChromeLink.Run(MutexName, QuitName); return; }
        if (Array.IndexOf(args, "--register-chrome") >= 0) { ChromeLink.Register(); return; }
        // 업데이터가 새 판을 켤 때: 이전 판이 끝나기를 기다렸다 켜지고, 바뀌었다고 알린다.
        bool wait = Array.IndexOf(args, "--wait") >= 0, updated = Array.IndexOf(args, "--updated") >= 0;
        // 크롬 스크립트 설정 창의 '번역 도우미 켜기' 가 th-korean-helper:// 주소로 부른 것(Updater.RegisterLink).
        bool fromLink = false;
        foreach (string a in args) if (a.StartsWith(Updater.LinkScheme + ":", StringComparison.OrdinalIgnoreCase)) fromLink = true;
        bool created;
        using (Mutex m = new Mutex(true, MutexName, out created))
        {
            if (!created && wait)
            {
                try { created = m.WaitOne(20000); }
                catch (AbandonedMutexException) { created = true; }
            }
            if (!created)
            {
                // 이미 켜져 있다 — 아무 일도 없으면 눌러도 안 되는 줄 아니, 켜진 쪽이 알림을 띄우게 한다.
                if (fromLink) try { EventWaitHandle.OpenExisting(PingName).Set(); } catch { }
                return;
            }
            // 모니터마다 배율이 달라도 LINE 을 제 크기로 뜨게(시스템 배율로 맞추면 PrintWindow 그림이 늘어나 흐려져
            // 태국어를 못 읽었다). 윈도우 10 1703 보다 옛것이면 예전 방식으로.
            try { if (!Native.SetProcessDpiAwarenessContext((IntPtr)(-4))) Native.SetProcessDPIAware(); }
            catch (EntryPointNotFoundException) { Native.SetProcessDPIAware(); }
            Application.EnableVisualStyles();
            // 화면 쪽 오류는 창을 띄우지 않고 기록만 한다.
            Application.SetUnhandledExceptionMode(UnhandledExceptionMode.CatchException);
            Application.ThreadException += delegate (object s, ThreadExceptionEventArgs e) { Log.Write("오류: " + e.Exception); };
            dir = Path.GetDirectoryName(Application.ExecutablePath);
            dataDir = Path.Combine(dir, "data");
            Directory.CreateDirectory(dataDir);
            Log.FilePath = Path.Combine(dataDir, "line-helper.log");
            settingsFile = Path.Combine(dataDir, "settings.txt");
            if (Engine.FindNode() == null)
            {
                MessageBox.Show("Node.js 가 없어 번역 엔진을 띄울 수 없습니다.\nhttps://nodejs.org 에서 LTS 를 설치한 뒤 다시 켜 주세요.\n\nNode.js was not found, so the translation engine cannot start.\nInstall the LTS version from https://nodejs.org and start this program again.", "번역 도우미 · Translation Helper");
                return;
            }
            LoadSettings();
            // 파일 이름을 바꾼 뒤에도(LineHelper.exe → 번역도우미.exe) 윈도우 켤 때 지금 파일로 뜨게 경로를 다시 적는다.
            try { if (AutoStart) AutoStart = true; } catch { }
            Log.Write("시작 — 대상 " + target + ", 언어 " + (Lang == "" ? "끔" : Lang) + ", 언어 막대 "
                + string.Join("·", Array.ConvertAll(LangBar.Langs, l => l[1])));
            engine = new Engine(dir);
            MyLang.Init(dataDir, engine);
            ui = new Control();
            ui.CreateControl();
            IntPtr force = ui.Handle;
            bar = new LangBar();
            note = new Note();
            barHwnd = bar.Handle;
            noteHwnd = note.Handle;
            overlay = new Overlay();
            IntPtr overlayHandle = overlay.Handle;
            LoadSent();
            new Thread(OcrLoop) { IsBackground = true }.Start();
            SetupTray();
            // 옮긴 메뉴·막대 글이 오면 다시 그린다(내 언어가 한국어가 아닐 때).
            MyLang.Changed += delegate { ui.BeginInvoke((MethodInvoker)delegate { RefreshTray(); bar.RefreshText(); }); };
            ScreenKorean.Start(engine, dataDir, ui, screenTest);
            LiveCaption.Start(engine);
            Updater.Start(dir, engine);
            if (updated) Show("번역 도우미", "새 판으로 바꿨습니다", false, 5000);
            if (fromLink) { Log.Write("크롬 '번역 도우미 켜기' 로 켜짐"); Show("번역 도우미를 켰습니다", Ready, false, 6000); }
            EventWaitHandle ping = new EventWaitHandle(false, EventResetMode.AutoReset, PingName);
            new Thread(delegate ()
            {
                while (ping.WaitOne())
                {
                    Log.Write("크롬 '번역 도우미 켜기' — 이미 켜져 있음");
                    Show("번역 도우미가 켜져 있습니다", Ready, false, 6000);
                }
            }) { IsBackground = true }.Start();
            EventWaitHandle quitSignal = new EventWaitHandle(false, EventResetMode.AutoReset, QuitName);
            new Thread(delegate ()
            {
                if (!quitSignal.WaitOne()) return;
                Log.Write("크롬 '멀티 번역기' 에서 끔");
                Quit();
            }) { IsBackground = true }.Start();
            ClipWatcher clip = new ClipWatcher();
            clip.Changed += OnClipboard;
            hookProc = HookCallback;
            hook = Native.SetWindowsHookEx(Native.WH_KEYBOARD_LL, hookProc, Native.GetModuleHandle(null), 0);
            new Thread(PollLoop) { IsBackground = true }.Start();
            System.Windows.Forms.Timer place = new System.Windows.Forms.Timer();
            place.Interval = 150;
            place.Tick += delegate { PlaceBar(); };
            place.Start();
            ThreadPool.QueueUserWorkItem(delegate { try { engine.Call("warm", "", "", 60000); Log.Write("용어집 준비됨"); } catch (Exception e) { Log.Write("준비 실패: " + e.Message); } });
            Application.Run();
            LiveCaption.Stop();
            Native.UnhookWindowsHookEx(hook);
            Native.RemoveClipboardFormatListener(clip.Handle);
            tray.Visible = false;
            engine.Stop();
        }
    }

    // 켜졌다는 알림의 아랫줄. 화면 글 표의 열쇠에는 '=' 를 쓸 수 없어 다른 언어는 화살표로.
    static string Ready { get { return "LINE 보내기·받기, 아무 프로그램 창에서 " + ScreenKorean.HotkeyName + (MyLang.Ko ? " = " : " → ") + "화면 번역"; } }

    // 크롬 '번역 도우미 켜기' 로 다시 불렸을 때 이미 켜진 판에 알리는 신호.
    static string PingName { get { return "Local\\th-korean-line-helper-ping-" + target; } }
    // 하나만 켜지게 하는 잠금. 크롬 확장이 켜져 있는지 볼 때도 이것을 본다(ChromeLink.IsRunning).
    static string MutexName { get { return "Local\\th-korean-line-helper-" + target; } }
    // 크롬 '멀티 번역기' 의 [끄기] 가 보내는 신호.
    public static string QuitName { get { return "Local\\th-korean-line-helper-quit-" + target; } }

    static void LoadSettings()
    {
        bool bothSet = false; // bothdefault=1 이 있으면 +한 을 사람이 고른 값 그대로 둔다
        try
        {
            foreach (string line in File.ReadAllLines(settingsFile))
            {
                int eq = line.IndexOf('=');
                if (eq < 0) continue;
                string k = line.Substring(0, eq), v = line.Substring(eq + 1);
                if (k == "lang") Lang = v;
                if (k == "receive") Receive = v != "0";
                if (k == "both") Both = v == "1";
                if (k == "bothdefault") bothSet = true;
                if (k == "korean") ShowKorean = v != "0";
                if (k == "livecaption") LiveCaption.On = v != "0";
                if (k == "screenlang" && v == "th") v = "tess:th"; // 예전 판의 '태국어' 칸 = 지금의 '이 언어로 먼저 읽기 › 태국어'
                if (k == "screenlang" && (v == "auto" || v == "latin" || v.StartsWith("win:") || System.Text.RegularExpressions.Regex.IsMatch(v, "^tess:[a-z]{2,3}(-[A-Z]{2})?$"))) ScreenKorean.Lang = v;
            }
        }
        catch { }
        // 예전 판의 설정(+한 기본 꺼짐)은 한 번만 켜 둔다. 그 뒤에 트레이·막대에서 끄면 그대로 둔다.
        if (!bothSet)
        {
            Both = true;
            SaveSettings();
        }
    }

    static void SaveSettings()
    {
        try
        {
            File.WriteAllText(settingsFile, "lang=" + Lang + "\r\nreceive=" + (Receive ? "1" : "0") + "\r\nboth=" + (Both ? "1" : "0") + "\r\nbothdefault=1"
                + "\r\nkorean=" + (ShowKorean ? "1" : "0") + "\r\nlivecaption=" + (LiveCaption.On ? "1" : "0") + "\r\nscreenlang=" + ScreenKorean.Lang + "\r\n");
        }
        catch { }
    }

    public static void SetBoth(bool on)
    {
        Both = on;
        SaveSettings();
        bar.Invalidate();
        RefreshTray();
        Log.Write("한국어 같이 보내기: " + (on ? "켬" : "끔"));
    }

    public static void SetLang(string id)
    {
        Lang = id;
        SaveSettings();
        bar.Invalidate();
        RefreshTray();
        Log.Write("언어: " + (id == "" ? "끔" : id));
    }

    static string LangName(string id)
    {
        foreach (string[] l in LangBar.Langs) if (l[0] == id) return MyLang.T(l[2]);
        return id;
    }

    // 크롬 '멀티 번역기' 에서 내 언어를 바꿨다(MyLang.Poll) — 엔진을 다시 띄워(스크립트가 새 값으로 뜬다) 말풍선을 새로 옮기고
    // 메뉴·막대 글을 바꾼다.
    static void OnMyLangChanged()
    {
        // 고른 보낼 언어가 이제 내 언어라 목록에서 빠졌으면 끈다(한국어 → 한국어로 바꿔 보내지 않게).
        if (Lang != "" && !Array.Exists(LangBar.Langs, l => l[0] == Lang)) { Lang = ""; SaveSettings(); }
        engine.Stop();
        lock (msgs) msgs.Clear();
        ui.BeginInvoke((MethodInvoker)delegate { RefreshTray(); bar.RefreshText(); });
        Show("번역 도우미", "내 언어를 바꿨습니다", false, 4000);
    }

    // ---- 트레이 ----

    static ContextMenuStrip menu;

    static void SetupTray()
    {
        menu = new ContextMenuStrip();
        tray = new NotifyIcon();
        tray.Icon = MakeIcon();
        tray.ContextMenuStrip = menu;
        tray.Visible = true;
        RefreshTray();
    }

    // 크롬 확장과 같은 아이콘(extension/icons/icon16.png · icon32.png 그대로). 2026-12-23 전에는 초록 동그라미에 '태'(태국어)였다 —
    // 30개 언어는 모두 평등하다(사용자). 그림을 바꾸면 여기도: tests/helper-ui.test.js 가 두 그림이 같은지 본다.
    static Icon MakeIcon()
    {
        byte[] png = Convert.FromBase64String(SystemInformation.SmallIconSize.Width <= 16 ? Icon16 : Icon32);
        using (MemoryStream m = new MemoryStream(png))
        using (Bitmap b = new Bitmap(m))
            return Icon.FromHandle(b.GetHicon());
    }
    const string Icon16 = "iVBORw0KGgoAAAANSUhEUgAAABAAAAAQCAYAAAAf8/9hAAAC0UlEQVR42o2TS2hddRDGf///+Z/cR9JE26gYhdTHImJNNlpTC4LoQizddCWYpC2u3KkL24pSG0TsQjfiUvoI0kXBx0KorXYVUYNJRW"
        + "lENCXRUoPJLTc33nPOPffMjIvbxAcIzmaGYeb74Jv5HMDOl69PlMrVo1maDrbz3JuqM1VMFRPFVDq1igXvNA5hqZU2j10+8cBp9/Ara2MhLk01k5zukLG16jrD1gFgA+hGr1bPWWs6qiVP3mqOB48e"
        + "byY5u+8RObJva3RLnwfAOwCwTkJUcThW6gWTp67KxUtJVAl23D10uGaxFz4+tI3+Xs//ieuNgsef/540E3zeLujvcdzc4zDrMGZ5h1fMKFRZzzNenD5LvZVSqNLb47ntppi8VRBQRQUKgVIMX//Y5s"
        + "Dbdc5P9uO21Hjm3CnEhN/Tdb5cXsBhvPvoODEeUcFviLMRF7/N2X1fiQ++Srijuo03d+2jnqfMPf0qadHmyINPMdw/QJJnOLUbAKJ0BUcjMT6dbVHugk9mckRg1+13sX/oEYZPHuLJwR3s3T6Cw2Nm"
        + "YNoBKERxDs7Ptbh3ILD/iQp93Y7p+YyPFr/hwtJlynGJmeUrnPzhCxp5ijdDRQgmQnAOUeOxkS727CxR6XKceKGPRt7ipZlLjA2NMjE0ytmfZ/lwYZY9gyMEByqCG35uwaqxce6N7fR1RwAUYoTI/e"
        + "cZk1QZPTDN+h85PnilttZmcmqZWqOgXfx72TbfSTFWGy0OvzPPai0j9kaQQtlShvcvrFKJjdefvZP5xYS3zlylVs+JnKF/e+fllZRff0uolqAohKAi13wUD1TiTIbvrkRnPlvhtfeWaCZtgu8I9Zcn"
        + "hOCgu+xE1UcmxTW34+B3Yy4qTzktuLVX+OmXhFIMsTekELB/ulJFMIswA5Fs3AHcPzE3gSsdzbJ0sByJF1GnorBpY920sykK0ZK102OLn+89/ScV07r64wsKxgAAAABJRU5ErkJggg==";
    const string Icon32 = "iVBORw0KGgoAAAANSUhEUgAAACAAAAAgCAYAAABzenr0AAAHqklEQVR42q2Xe2xcxRXGf2fm7q69tmM7mBJwEkyIAiaENwQCRYBKC82jpWBAlCKBqGgREDVIbWmBiqK+W6nQqg8hUSpaShPcREqKeJ"
        + "RAQSUlhKSBJIWQhDwBByex89jHvXfO6R+7a6+dAKIw0mh3596db86Z7zvfjAD09JhfsEDC6d/aPTHbmJtLsFmqSReqGTMVzMAM+8BPHfo96plhJIjbjLEkKZTuW/fwiVt7eub7BQuuDFIDP/vOXVe6"
        + "qOl+cZkjQlLAQgxmSB3Ahy/CsOp7tTFTQ80Q8YjLoaHcp8n+29b84dT5PT3mBWD6XXsvzzS0PBbKBUJSDE5wAlJOlDQdjsz00BF/0CK8g6wHVTVVVXEZ73wDaWngirV/PKVXzvpe/3in2VdFXFtISu"
        + "qd+HKslGPlqLGOsc2CwzBjODIOTnX9eO1dVWXXYMq2nWWyEeQiIQ0hOJdxGuIBl8pJkaTRPN/Q1J4U9gTvxBfLyuEtwm0zx/Dp7iytecfHaXsPBJ5/bT8/f/QddvSXyWfFp2kp+ExLe6r75snZ39m9"
        + "CZ/pIpSJU5OxTcKDN7cxocPzSbYd/THX3LuBd3fFZL2ZEaEh3uwUm2AhFgEplZXbZzcxocOTpGAfEcSAoEowHR4ziFOjsyPLndd2Uo4DAmKaCGYTnBgRZpQTpXOs4/wTcphB5EHqJ7cPX5AA3jm8uK"
        + "F3RSDjK0o+/5QWusblKJVDjTeRM1MEI0mVjhYhnxNEKn8cMblUAGxExEYwHerFNOHxLWt4ats6BEhNUTMUxTByGcen2iKStIJZ2QgbyfD3a+XEcCJkovqIBV+30sbIcdOzf+JAUmL3V39JJK4uN8Op"
        + "tDr1RFV0UDsIPyg4B8+ujrn9gX2MyQsPzWvlmHEOEJ7Z/jr3LFtIS2MLToRSSCiGhD0HBjhzwQ85Mt8KAgP7B7l+2gVc3z2DoLX0V+pIZGZD6Ri9Aqn2vz5fon9QeXsXLFle5tY5jRhQTBP6i/tZM/"
        + "gee/b1M/nwozm2tYPu9nHsKRdYvGEFPpNjSlM7B5K4moAaFsMZqC8staZWiX7XXuXJV8p8+aIGXn0rZeGLZW6ZnQdg1tHTmHXdNB7f8hoz5/+AO06/lBu6ZwCwdMcbfPaRe5h7xuf5xbk9Q/N6kWr0"
        + "Dsxw9WXU6iimVSU9tTKmb49y4+fyzDwzx8vrE9ZtTRGB1Cp1/sLO4+k8fCJ3L/sbxTQB4I4XeyGb46ap52NmpNUJbVTpdowym1pzVf70/qvE5KMiWpuE48ZHOIHFL5WHSKhmNEYZvj/9C+x4dyPffL"
        + "GXH698guVvvszNp1/ClLYjUDN8jZCjHPSQHNAq+Ta8HVi9KSUJxllzdyEiNDcKT6+MmfelPBkvBINEAzd0n8uzO9bz61VPgjjOO/4c7j/vKoJVRChmiAgYI0wtGmkiNrz/wOMryryzW7nrmiZO7Kro"
        + "77EXSixaVuaVNxPO6c4OSe2lvk28VxisBKEpcUh5bsd6Luicgh+hwpEmdsgMeAdxCov/Xaazw/H1mXnG5CuzNOWE+S+UWPJSwnGTEp7eso5HN7zMovXLIS5x3WmX0Jpr5FfLF3Phtnu5aNKpXD7pFD"
        + "4zcSpT2o7ARtl4hGmFenUZEAEn8NtbxtCYFcbkhVAl5blTs6z+zWE0ZBw7izu5+onfQWk/Z3WdzLfPuJTLJp0KwOyuk/jRir+zdONKlm58haVX313hg+qhMlBJjdSpIPIw+ahhR/RVDnlg8pFRtSiP"
        + "Y+Hs2zANXHbsadXtq2zpxRO6uXhCN0u3v86BNObCzuOq80j1wCIjOeDFGNgfiFMj4yuFvyYKN8oX1CoKQIwvHnPycOU0rbJdCKY4ES4af/zQwlRh92CMd2DVTLjKycXIRbD53TIrNxQrGk8NJweD1x"
        + "ZUMScZMiKDYalVv9eel5KAE+E/b+xlw5YDNGQE1WodqCeEYPzkL30UykomkkOakqoR6jomYHLQeK2LCQ0ZTylW7vn9etS04qNV3KFCpGrkc8Katwpc/9PNrN1cJIRhgzKrgDsn+I/QnRPWbtzHtd9d"
        + "xYp1AzQ3eEKwIUOSk7+23oZYqYpzUCgF4li579YJzJnRTpLaUEb+uWqQhc/3k/GVKljvIcNSHg7q7fdKrPrvIIVSSkujJw06yg1VU6jJ0QjByGcFU+jsyKIKmUjYVwj87JHtPPxEH3EyfKBA9X2P5W"
        + "ZG5KAx52hudKPAwUzTyMy2ORd1aUgrJcCMYqwc2R5x4jGNOAfPrRrk3oe28vqWAu3NnuYGqQNzh7gjuBHlNgSt8qUKrmYiHrOwLTLTReJz37CkFKoypVAMTJ/RBgZ3PrCFPz+1Ey9wWIsnSfXg+8CH"
        + "XlRsdOQqvtGTlhfJtBtXj8cyryKuTdOyOhFfKKZcOr2N7TtLLFuzl47WCKqRfGxw1SASOQvJQJTISQIw9YbXLo8yLY9pUiCkpeDAFcuVS2k+JyOvZ/8vuJqZqYpEXlyONN57xdZn5vS6nh7zax+c1h"
        + "uKe65Skz6fafZGJA1ZoSH7CYEbiHhxUd4b0qfJ4FVbn5nTS8/8ilHWrsonfGXFRHG5uZjOCiHpEtWMmcnHAzczkwRkM2ZLnMb3bfrHnK30zPcsuDL8D/7pP9o3mp9QAAAAAElFTkSuQmCC";

    public static void RefreshTray()
    {
        string tip = MyLang.Ko ? "번역 도우미 — LINE " + (Lang == "" ? "보낼 때 그대로" : LangName(Lang) + "로 바꿔 보냄")
            : MyLang.T("번역 도우미") + " — LINE → " + (Lang == "" ? "—" : LangName(Lang));
        tray.Text = tip.Length > 63 ? tip.Substring(0, 63) : tip; // NotifyIcon.Text 는 63자까지
        menu.Items.Clear();
        ToolStripMenuItem langs = new ToolStripMenuItem(MyLang.T("보낼 때 바꿀 언어"));
        ToolStripMenuItem off = new ToolStripMenuItem(MyLang.T(MyLang.Ko ? "끄기 (한국어 그대로)" : "끄기 (쓴 말 그대로)"));
        off.Checked = Lang == "";
        off.Click += delegate { SetLang(""); };
        langs.DropDownItems.Add(off);
        foreach (string[] l in LangBar.InOrder(LangBar.Langs, x => MyLang.T(x[2])))
        {
            string id = l[0];
            ToolStripMenuItem it = new ToolStripMenuItem(MyLang.T(l[2]));
            it.Checked = Lang == id;
            it.Click += delegate { SetLang(id); };
            langs.DropDownItems.Add(it);
        }
        menu.Items.Add(langs);
        ToolStripMenuItem both = new ToolStripMenuItem(MyLang.Ko ? "바꾼 말 아래 한국어 원문도 같이 보내기 (+한)" : MyLang.T("바꾼 말 아래 원문도 같이 보내기") + " (" + LangBar.BothLabel + ")");
        both.Checked = Both;
        both.Click += delegate { SetBoth(!Both); };
        menu.Items.Add(both);
        ToolStripMenuItem kor = new ToolStripMenuItem(MyLang.T(MyLang.Ko ? "LINE 말풍선 옆에 한국어 보기" : "LINE 말풍선에 번역 보기"));
        kor.Checked = ShowKorean;
        kor.Click += delegate { ShowKorean = !ShowKorean; SaveSettings(); RefreshTray(); };
        menu.Items.Add(kor);
        ToolStripMenuItem recv = new ToolStripMenuItem(MyLang.T(MyLang.Ko ? "LINE 에서 복사한 외국어를 한국어로 보기" : "LINE 에서 복사한 외국어 번역 보기"));
        recv.Checked = Receive;
        recv.Click += delegate { Receive = !Receive; SaveSettings(); RefreshTray(); };
        menu.Items.Add(recv);
        ToolStripMenuItem screen = new ToolStripMenuItem(MyLang.T(MyLang.Ko ? "화면 번역: 앞 창 외국어를 한국어로 덮기" : "화면 번역: 앞 창 글을 번역으로 덮기") + " (" + ScreenKorean.HotkeyName + ")");
        screen.Checked = ScreenKorean.On;
        screen.Click += delegate
        {
            if (ScreenKorean.On) ScreenKorean.Off();
            else Show("화면 번역", "바꿀 프로그램 창을 앞에 두고 " + ScreenKorean.HotkeyName + " 를 누르세요", false, 6000);
        };
        menu.Items.Add(screen);
        // 화면 번역이 읽을 글자 — 기본은 알아서(30개 언어 글자 + 이 PC 에 깔린 윈도우 인식 언어), 손으로 고를 수도 있다.
        // 언어를 고르는 곳은 아래 '이 언어로 먼저 읽기' 하나뿐이다(2026-12-23 전에는 태국어만 따로 한 칸 더 있었다).
        // 아래쪽은 이 PC 의 윈도우 글자 인식 언어(일본어·중국어 …) — 고르면 그 인식기 하나로만 읽는다(방법 A, 2026-11-05).
        ToolStripMenuItem slang = new ToolStripMenuItem(MyLang.T("화면 번역 글자"));
        List<string[]> choices = new List<string[]> { new[] { "auto", MyLang.T("자동 (30개 언어 글자를 알아봄 + 이 PC 에 깔린 언어)") }, new[] { "latin", MyLang.T("로마자로 쓴 글만") } };
        foreach (string tag in ScreenKorean.WindowsLangs())
            choices.Add(new[] { "win:" + tag, ScreenKorean.LangLabel(tag) + " — " + MyLang.T("윈도우 글자 인식") });
        foreach (string[] l in choices)
        {
            string id = l[0];
            ToolStripMenuItem it = new ToolStripMenuItem(l[1]);
            it.Checked = ScreenKorean.Lang == id;
            it.Click += delegate { ScreenKorean.SetLang(id); SaveSettings(); RefreshTray(); };
            slang.DropDownItems.Add(it);
        }
        // 번역 도우미에 든 글자 인식기(Tesseract)로 그 언어를 먼저 읽기 — 30개 언어 모두(2026-11-19). 자동도 키릴·아랍·인도 글자·
        // 크메르·미얀마 … 를 알아보지만, 라오어처럼 태국어와 닮은 글자는 여기서 고르는 쪽이 정확하다.
        ToolStripMenuItem tess = new ToolStripMenuItem(MyLang.T("이 언어로 먼저 읽기 (번역 도우미의 글자 인식기)"));
        foreach (string[] l in LangBar.InOrder(RemoteConfig.Languages(), x => MyLang.T(x[2])))
        {
            string code = l[0] == "zh" ? "zh-CN" : l[0];
            if (code == MyLang.Code || l[0] == MyLang.Code) continue; // 내 언어는 읽을 일이 없다
            string id = "tess:" + code;
            ToolStripMenuItem it = new ToolStripMenuItem(MyLang.T(l[2]));
            it.Checked = ScreenKorean.Lang == id;
            it.Click += delegate { ScreenKorean.SetLang(id); SaveSettings(); RefreshTray(); };
            tess.DropDownItems.Add(it);
            if (it.Checked) slang.Text = MyLang.T("화면 번역 글자") + " · " + MyLang.T(l[2]);
        }
        slang.DropDownItems.Add(new ToolStripSeparator());
        slang.DropDownItems.Add(tess);
        // 다른 언어는 윈도우 설정에서 언어를 더하면 생긴다(윈도우에 글자 인식이 있는 35개).
        ToolStripMenuItem addLang = new ToolStripMenuItem(MyLang.T("다른 언어 더하기 (윈도우 설정)"));
        addLang.Click += delegate { try { Process.Start("ms-settings:regionlanguage"); } catch { } };
        slang.DropDownItems.Add(new ToolStripSeparator());
        slang.DropDownItems.Add(addLang);
        menu.Items.Add(slang);
        ToolStripMenuItem live = new ToolStripMenuItem(MyLang.T(MyLang.Ko ? "크롬 실시간 자막을 한국어로 덮기" : "크롬 실시간 자막을 번역으로 덮기"));
        live.Checked = LiveCaption.On;
        live.Click += delegate { LiveCaption.On = !LiveCaption.On; SaveSettings(); RefreshTray(); Log.Write("실시간 자막 한국어: " + (LiveCaption.On ? "켬" : "끔")); };
        menu.Items.Add(live);
        ToolStripMenuItem auto = new ToolStripMenuItem(MyLang.T("윈도우 켤 때 같이 켜기"));
        auto.Checked = AutoStart;
        auto.Click += delegate { AutoStart = !AutoStart; RefreshTray(); };
        menu.Items.Add(auto);
        ToolStripMenuItem upd = new ToolStripMenuItem(MyLang.T("업데이트 확인"));
        upd.Click += delegate { ThreadPool.QueueUserWorkItem(delegate { Updater.Check(true); }); };
        menu.Items.Add(upd);
        ToolStripMenuItem logItem = new ToolStripMenuItem(MyLang.T("기록 보기"));
        logItem.Click += delegate { try { Process.Start("notepad.exe", "\"" + Log.FilePath + "\""); } catch { } };
        menu.Items.Add(logItem);
        // 문제 알리기(2026-11-22) — 환경·오류 기록(대화 글은 뺌)을 복사하고 GitHub 새 글 화면을 연다(ChromeLink.cs Report).
        ToolStripMenuItem reportItem = new ToolStripMenuItem(MyLang.T("문제 알리기 (GitHub)"));
        reportItem.Click += delegate
        {
            Report.Open(Report.Body(Log.FilePath, MyLang.Code, Lang, ScreenKorean.Lang, ScreenKorean.WindowsLangs()));
        };
        menu.Items.Add(reportItem);
        menu.Items.Add(new ToolStripSeparator());
        ToolStripMenuItem quit = new ToolStripMenuItem(MyLang.T("끝내기"));
        quit.Click += delegate { Application.Exit(); };
        menu.Items.Add(quit);
    }

    const string RunKey = @"Software\Microsoft\Windows\CurrentVersion\Run";

    static bool AutoStart
    {
        get
        {
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(RunKey))
                return k != null && k.GetValue("th-korean-line-helper") != null;
        }
        set
        {
            using (RegistryKey k = Registry.CurrentUser.OpenSubKey(RunKey, true))
            {
                if (value) k.SetValue("th-korean-line-helper", "\"" + Application.ExecutablePath + "\"");
                else k.DeleteValue("th-korean-line-helper", false);
            }
        }
    }

    // ---- LINE 창·입력칸 ----

    static bool IsLineWindow(IntPtr h)
    {
        if (h == IntPtr.Zero) return false;
        uint pid;
        Native.GetWindowThreadProcessId(h, out pid);
        bool yes;
        lock (lineProcs)
        {
            if (lineProcs.TryGetValue(pid, out yes)) return yes;
            try { yes = string.Equals(Process.GetProcessById((int)pid).ProcessName, target, StringComparison.OrdinalIgnoreCase); }
            catch { yes = false; }
            lineProcs[pid] = yes;
        }
        return yes;
    }

    // 메시지 입력칸: 글자 칸 가운데 창 아래쪽(아래 45%)에 있는 것. 위쪽 칸은 친구·대화 검색이다.
    static bool IsComposer(AutomationElement el, IntPtr win)
    {
        if (el == null) return false;
        AutomationElement.AutomationElementInformation c = el.Current;
        if (c.ControlType != ControlType.Edit && c.ControlType != ControlType.Document) return false;
        Rectangle w = Native.WindowRect(win);
        System.Windows.Rect r = c.BoundingRectangle;
        if (r.IsEmpty || w.IsEmpty || r.Width < 40) return false;
        return r.Bottom > w.Top + w.Height * 0.55 && r.Top >= w.Top && r.Bottom <= w.Bottom + 2;
    }

    static AutomationElement FindComposer(IntPtr win)
    {
        AutomationElement root = AutomationElement.FromHandle(win);
        Condition cond = new OrCondition(
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit),
            new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document));
        AutomationElement best = null;
        double bestBottom = double.MinValue;
        foreach (AutomationElement e in root.FindAll(TreeScope.Descendants, cond))
        {
            try
            {
                if (!IsComposer(e, win)) continue;
                double b = e.Current.BoundingRectangle.Bottom;
                if (b > bestBottom) { bestBottom = b; best = e; }
            }
            catch { }
        }
        return best;
    }

    static Rectangle ToRect(System.Windows.Rect r)
    {
        return new Rectangle((int)r.Left, (int)r.Top, (int)r.Width, (int)r.Height);
    }

    // LINE 이 앞에 있으면 입력칸 자리를 알아 두고(막대를 그 위에 붙인다), 대화창의 말풍선을 읽는다.
    // LINE 이 뒤에 있어도 보이는 동안은 1초마다 읽는다(새로 온 말도 옆에 한국어가 붙게).
    static IntPtr lastLineWin = IntPtr.Zero;

    static void PollLoop()
    {
        int tick = 0;
        while (true)
        {
            Thread.Sleep(250);
            tick++;
            try
            {
                IntPtr fg = Native.GetForegroundWindow();
                if (Debugging && tick % 4 == 0) Log.Write("앞 창 " + fg + (fg == noteHwnd ? " (알림)" : fg == barHwnd ? " (막대)" : "") + " LINE=" + lastLineWin + " 막대=" + Native.IsWindowVisible(barHwnd) + " 입력칸=" + composerRect);
                if (fg == barHwnd || fg == noteHwnd) fg = lastLineWin; // 혹시 도우미 창이 앞에 와도 LINE 을 보던 중으로 친다
                fg = Native.GetAncestor(fg, Native.GA_ROOT);
                bool lineFg = IsLineWindow(fg) && !Native.IsIconic(fg);
                if (lineFg) lastLineWin = fg;
                if (tick % 8 == 0 && MyLang.Poll()) OnMyLangChanged(); // 크롬에서 내 언어를 바꿨다(2초마다 본다)
                if (tick % 240 == 60) ThreadPool.QueueUserWorkItem(delegate { MyLang.RefreshTable(); }); // 화면 글 표(1분마다 보고 때가 됐으면 받는다)
                // 켜자마자, 또는 쓰던 LINE 창이 닫혔으면 LINE 의 주 창을 찾아 둔다(LINE 을 눌러 앞에 내지 않아도 읽게).
                if (!lineFg && tick % 8 == 0 && (lastLineWin == IntPtr.Zero || !Native.IsWindowVisible(lastLineWin)))
                {
                    foreach (Process p in Process.GetProcessesByName(target))
                        if (p.MainWindowHandle != IntPtr.Zero && Native.IsWindowVisible(p.MainWindowHandle)) { lastLineWin = p.MainWindowHandle; break; }
                }
                IntPtr chatWin = lastLineWin;
                bool chatVisible = chatWin != IntPtr.Zero && Native.IsWindowVisible(chatWin) && !Native.IsIconic(chatWin);
                if (ShowKorean && chatVisible && (lineFg || tick % 4 == 0))
                {
                    Stopwatch rc = Stopwatch.StartNew();
                    try { ReadChat(chatWin, lineFg); }
                    catch (Exception e) { Log.Write("대화 읽기 오류: " + e.Message); ShowLabels(chatWin, Rectangle.Empty, null, false, false); }
                    if (rc.ElapsedMilliseconds > 700) Log.Write("대화 읽기 느림 " + rc.ElapsedMilliseconds + "ms");
                }
                else if (!ShowKorean || !chatVisible) ShowLabels(chatWin, Rectangle.Empty, null, false, false);
                if (!lineFg)
                {
                    lock (posLock) composerRect = Rectangle.Empty;
                    continue;
                }
                AutomationElement el = null;
                Rectangle rect = Rectangle.Empty;
                lock (posLock) { if (composerWindow == fg) el = composerEl; }
                if (el != null && (DateTime.Now - composerFoundAt).TotalSeconds < 3)
                {
                    try { rect = IsComposer(el, fg) ? ToRect(el.Current.BoundingRectangle) : Rectangle.Empty; }
                    catch { rect = Rectangle.Empty; }
                }
                if (rect.IsEmpty)
                {
                    el = FindComposer(fg);
                    rect = el != null ? ToRect(el.Current.BoundingRectangle) : Rectangle.Empty;
                    lock (posLock) { composerEl = el; composerWindow = fg; composerFoundAt = DateTime.Now; }
                }
                lock (posLock) composerRect = rect;
            }
            catch (Exception e)
            {
                lock (posLock) composerRect = Rectangle.Empty;
                Log.Write("입력칸 찾기 오류: " + e.Message);
                Thread.Sleep(1000);
            }
        }
    }

    static void PlaceBar()
    {
        Rectangle r;
        lock (posLock) r = composerRect;
        IntPtr fg = Native.GetForegroundWindow();
        bool keep = fg == barHwnd || fg == noteHwnd || (menu != null && menu.Visible);
        HoverLabels(fg);
        if (r.IsEmpty && !keep) { if (bar.Visible) { bar.Hide(); bar.SetExpanded(false); } return; }
        if (r.IsEmpty) return;
        // '번역' 단추는 입력칸 안 오른쪽 아래에 둔다. 예전처럼 입력칸 위에 띄우면 내가 보낸 말풍선(오른쪽 아래)을 가렸고,
        // 입력칸 위쪽에 두면 치는 글을 가렸다(사용자 2026-11-04). 펼친 언어 칸은 단추에서 왼쪽 위로 자란다(고르는 동안만).
        Point corner = new Point(r.Right - 6, r.Bottom - 4);
        Point p = new Point(corner.X - bar.Width, corner.Y - bar.Height);
        if (bar.Location != p || !bar.Visible) bar.ShowAt(new Rectangle(p, bar.Size));
    }

    // ---- 받은 말: 말풍선 옆 한국어 ----
    // LINE 은 메시지 글자를 다른 프로그램에 주지 않는다. 대신 메시지 목록의 줄마다 자리(ListItem 의 사각형)는
    // 알려 준다. 그래서 LINE 창을 그림으로 떠서(PrintWindow — 다른 창에 가려져도 된다) 줄마다 말풍선을 찾고,
    // 말풍선 안 글자를 읽어(engine ocr) 옮긴 뒤, 말풍선 옆 빈자리에 한국어를 겹쳐 그린다.

    static readonly Dictionary<string, Msg> msgs = new Dictionary<string, Msg>();
    static readonly List<KeyValuePair<string, Bitmap[]>> ocrJobs = new List<KeyValuePair<string, Bitmap[]>>();
    static readonly Dictionary<string, bool> jobMine = new Dictionary<string, bool>();
    static readonly Dictionary<string, string> jobText = new Dictionary<string, string>(); // LINE 이 알려 준 글(있으면 OCR 안 함)
    static AutomationElement msgList;

    // LINE 26.6 의 줄 이름: 받은 말 '와리사, ค่ะคุณปู่, 오후 4:08', 보낸 말 'ถ้าหิว…, 오후 4:08, 읽음', 스티커 '와리사, , 오후 4:07',
    // 날짜 줄 '2026년 11월 4일'. 끝의 시각·읽음, 받은 말이면 앞의 보낸 사람을 떼고 글만 돌려준다. 모르는 모양이면 null(그림에서 읽는다).
    // '읽음' 이 붙어 있으면 내가 보낸 말이다(그림으로 가린 쪽보다 확실).
    static readonly Regex RowRead = new Regex(@",\s*(읽음|Read|既読|已读|已讀|อ่านแล้ว)(\s*\d+)?\s*$");
    static readonly Regex RowTime = new Regex(@",\s*(오전|오후|AM|PM|午前|午後|上午|下午)?\s*\d{1,2}:\d{2}(\s*(AM|PM|am|pm|น\.))?\s*$");

    static string RowText(string name, ref bool mine)
    {
        if (string.IsNullOrEmpty(name)) return null;
        string s = name;
        Match rd = RowRead.Match(s);
        if (rd.Success) { s = s.Substring(0, rd.Index); mine = true; }
        Match t = RowTime.Match(s);
        if (!t.Success) return null;
        s = s.Substring(0, t.Index);
        // 답장: 'parkyh님의 메시지에 대한 와리사님의 답장. parkyh님의 원본 메시지: (인용한 말) 답장: (답한 말)' — 답한 말만.
        int q = s.IndexOf("님의 원본 메시지: ");
        if (q >= 0)
        {
            int a = s.LastIndexOf(" 답장: ");
            return a > q ? s.Substring(a + 5).Trim() : null;
        }
        if (!mine)
        {
            int c = s.IndexOf(", ");
            if (c < 0) return null;
            s = s.Substring(c + 2);
        }
        return s.Trim();
    }

    // 한국어가 꽤 들어 있으면('+한' 으로 보낸 말) 옮기지 않는다. 태국어 가운데 낱말 하나('“쑥”')는 옮긴다.
    static bool HasKorean(string text)
    {
        int ko = MyLang.CountScript.Matches(text).Count; // 내 언어 글자(한국어면 한글)
        return ko >= 2 && ko * 5 >= Thai.Matches(text).Count;
    }

    // 옮길 말인가 — 태국어만이 아니라 내 말이 아닌 모든 언어(2026-11-05 사용자: 모든 언어로).
    // 글자가 두 개 넘고 내 언어 글자가 거의 없으면. 주소·메일은 말이 아니라 세지 않는다. 내 언어가 로마자 언어(영어 등)면
    // 글자로는 못 가르니 옮겨 보고, 그대로 오면 내 말로 본다(SameText).
    static readonly Regex Letter = new Regex("\\p{L}");
    static readonly Regex NotWords = new Regex("https?://\\S+|www\\.\\S+|\\S+@\\S+\\.\\S+");
    static bool Foreign(string text)
    {
        if (string.IsNullOrEmpty(text)) return false;
        string s = NotWords.Replace(text, "");
        int all = Letter.Matches(s).Count;
        Regex my = MyLang.Unsure ? null : MyLang.Script; // 글자로 모르는 언어는 엔진에 물어 보고 그대로 오면 내 말
        int mine = my != null ? my.Matches(s).Count : 0;
        if (Thai.Matches(s).Count >= 2 && MyLang.Code != "th") return !HasKorean(s); // 태국어는 예전 그대로
        return all - mine >= 2 && mine * 5 < all - mine;
    }

    static string NormText(string s)
    {
        return Regex.Replace(Regex.Replace(s ?? "", "\\s+", " "), "[\\s.!?~,。！？]+$", "").Trim().ToLowerInvariant();
    }
    public static bool SameText(string a, string b) { return NormText(a) == NormText(b); }
    static IntPtr msgListWin = IntPtr.Zero;
    static DateTime msgListAt = DateTime.MinValue;
    static string hoverKey;
    static Dictionary<string, KeyValuePair<Label, int>> sticky = new Dictionary<string, KeyValuePair<Label, int>>();

    // 메시지 목록: 입력칸보다 위에 있는 목록 가운데 가장 큰 것(왼쪽의 대화방 목록은 입력칸 아래까지 내려온다).
    static AutomationElement FindMessageList(IntPtr win)
    {
        Rectangle comp;
        lock (posLock) comp = composerWindow == win ? composerRect : Rectangle.Empty;
        AutomationElement best = null;
        double bestArea = 0;
        AutomationElement root = AutomationElement.FromHandle(win);
        foreach (AutomationElement e in root.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.List)))
        {
            System.Windows.Rect r = e.Current.BoundingRectangle;
            if (r.IsEmpty || r.Width < 200 || r.Height < 80) continue;
            if (!comp.IsEmpty && (r.Bottom > comp.Top + 8 || r.Right < comp.Left || r.Left > comp.Right)) continue;
            double area = comp.IsEmpty ? r.Width : r.Width * r.Height; // 입력칸을 모르면 넓은 쪽(메시지 목록이 대화방 목록보다 넓다)
            if (area > bestArea) { bestArea = area; best = e; }
        }
        return best;
    }

    static void ReadChat(IntPtr win, bool lineFg)
    {
        if (msgListWin != win || msgList == null || (DateTime.Now - msgListAt).TotalSeconds > 3)
        {
            msgList = FindMessageList(win);
            msgListWin = win;
            msgListAt = DateTime.Now;
        }
        if (msgList == null) { ShowLabels(win, Rectangle.Empty, null, false, false); return; }
        Rectangle lr;
        AutomationElementCollection items;
        CacheRequest cr = new CacheRequest();
        cr.Add(AutomationElement.BoundingRectangleProperty);
        cr.Add(AutomationElement.ControlTypeProperty);
        cr.Add(AutomationElement.NameProperty);
        try
        {
            lr = ToRect(msgList.Current.BoundingRectangle);
            using (cr.Activate()) items = msgList.FindAll(TreeScope.Children, Condition.TrueCondition);
        }
        catch (ElementNotAvailableException) { msgList = null; return; }
        Rectangle wr = Native.WindowRect(win);
        if (lr.IsEmpty || wr.IsEmpty) return;

        int[] px;
        using (Bitmap cap = new Bitmap(wr.Width, wr.Height, System.Drawing.Imaging.PixelFormat.Format32bppArgb))
        {
            using (Graphics g = Graphics.FromImage(cap))
            {
                IntPtr dc = g.GetHdc();
                Native.PrintWindow(win, dc, Native.PW_RENDERFULLCONTENT);
                g.ReleaseHdc(dc);
            }
            System.Drawing.Imaging.BitmapData bd = cap.LockBits(new Rectangle(0, 0, wr.Width, wr.Height),
                System.Drawing.Imaging.ImageLockMode.ReadOnly, System.Drawing.Imaging.PixelFormat.Format32bppArgb);
            px = new int[wr.Width * wr.Height];
            for (int y = 0; y < wr.Height; y++) Marshal.Copy(bd.Scan0 + y * bd.Stride, px, y * wr.Width, wr.Width);
            cap.UnlockBits(bd);
        }

        List<Label> labels = new List<Label>();
        Dictionary<string, KeyValuePair<Label, int>> nextSticky = new Dictionary<string, KeyValuePair<Label, int>>();
        StringBuilder trace = new StringBuilder(); // 줄마다 무엇이 됐는지(표시 개수가 바뀔 때 기록에 남긴다)
        bool dark = false;
        foreach (AutomationElement it in items)
        {
            // LINE 26.5 까지는 줄이 ListItem(이름 없음), 26.6(2026-11-05) 부터는 Text 이고 이름에 '보낸 사람, 글, 시각, 읽음' 이 들어 있다.
            ControlType ct = it.Cached.ControlType;
            if (ct != ControlType.ListItem && ct != ControlType.Text) continue;
            Rectangle r = ToRect(it.Cached.BoundingRectangle);
            if (r.Bottom <= lr.Top || r.Top >= lr.Bottom) continue; // 화면 밖 줄(26.6 은 대화 전체 줄을 다 알려 준다)
            trace.Append(" ").Append(r.Top - lr.Top).Append(":");
            if (r.Height < 16 || r.Top < lr.Top || r.Bottom > lr.Bottom) { trace.Append("cut"); continue; } // 반쯤 가린 줄은 반쪽 글자를 읽는다
            Rectangle rc = new Rectangle(r.X - wr.X, r.Y - wr.Y, r.Width, r.Height);
            rc.Intersect(new Rectangle(0, 0, wr.Width, wr.Height));
            Bubble b = Chat.Analyze(px, wr.Width, rc);
            string rowKey = r.Left + "," + r.Top + "," + r.Width + "," + r.Height;
            if (b == null)
            {
                // 그리는 도중을 뜬 그림이면 한 번쯤 말풍선을 못 찾는다 — 같은 자리에 있던 표시는 잠깐(세 번까지) 둔다.
                trace.Append("none");
                DebugRow(px, wr.Width, rc);
                KeyValuePair<Label, int> keep;
                if (sticky.TryGetValue(rowKey, out keep) && keep.Value < 3)
                {
                    labels.Add(keep.Key);
                    nextSticky[rowKey] = new KeyValuePair<Label, int>(keep.Key, keep.Value + 1);
                }
                continue;
            }
            dark = Chat.Luma(b.Bg) < 128;
            // LINE 이 글자를 알려 주면(26.6~) 그 글자를 그대로 쓴다 — 그림에서 읽지 않으니 흐린 글자·빠진 모음이 없다.
            string uiText = RowText(it.Cached.Name, ref b.Mine);
            string key = uiText != null ? "t" + Chat.TextHash(uiText) + (b.Mine ? "m" : "p") : b.Hash;
            trace.Append(key.Substring(uiText != null ? 1 : 0, 4));
            b.Row.Offset(wr.X, wr.Y);
            b.Box.Offset(wr.X, wr.Y);
            b.InkLeft += wr.X;
            b.InkRight += wr.X;
            Msg m;
            lock (msgs)
            {
                if (msgs.Count > 3000) msgs.Clear();
                if (!msgs.TryGetValue(key, out m) || (m.Done && m.Ko == "" && m.FailedAt != DateTime.MinValue && (DateTime.Now - m.FailedAt).TotalSeconds > 20))
                {
                    m = new Msg();
                    msgs[key] = m;
                    Bitmap[] img = null;
                    if (uiText == null)
                    {
                        Rectangle box = b.Box;
                        box.Offset(-wr.X, -wr.Y);
                        img = Chat.PrepareOcr(px, wr.Width, box, b.Fill, b.Bg);
                    }
                    lock (ocrJobs)
                    {
                        ocrJobs.Add(new KeyValuePair<string, Bitmap[]>(key, img));
                        jobMine[key] = b.Mine;
                        if (uiText != null) jobText[key] = uiText;
                        Monitor.Pulse(ocrJobs);
                    }
                }
            }
            if (!m.Done || m.Ko == "") { trace.Append(m.Done ? "-" : "?"); continue; }
            // 흐려 확실히 못 읽은 말풍선은 아무것도 덧그리지 않는다(엉뚱한 뜻보다 낫다 — 복사하면 옮겨 준다).
            if (m.Mark == "?") { trace.Append("~"); continue; }
            trace.Append("+");
            Label l = new Label();
            l.Mine = b.Mine;
            l.Thai = m.Thai;
            l.Ko = m.Ko;
            l.Text = m.Mark == "" ? m.Ko : m.Mark + " " + m.Ko;
            l.Hover = b.Box;
            // 말풍선을 같은 색으로 다시 그려 원래 말 아래 줄에 한국어(Overlay.DrawBubble). 내가 '+한' 없이 태국어로만 보낸
            // 예전 말풍선도 같은 모양 — '+한' 으로 보낸 것은 한국어가 들어 있어 여기까지 오지 않는다(옮길 말 없음).
            l.Box = b.Box;
            l.Fill = b.Fill;
            l.MaxBottom = Math.Min(b.Row.Bottom, lr.Bottom);
            int top = b.Box.Top, h = Math.Max(b.Box.Height, 22);
            if (top + h > lr.Bottom) h = lr.Bottom - top;
            l.Avail = b.Mine ? Rectangle.FromLTRB(b.Row.Left + 10, top, b.InkLeft - 8, top + h)
                             : Rectangle.FromLTRB(b.InkRight + 8, top, b.Row.Right - 10, top + h);
            labels.Add(l);
            nextSticky[rowKey] = new KeyValuePair<Label, int>(l, 0);
        }
        sticky = nextSticky;
        ShowLabels(win, lr, labels, dark, lineFg, trace.ToString());
    }

    public static bool Debugging { get { return File.Exists(Path.Combine(dataDir, "debug")); } }
    static int lastLabelCount = -1;
    static string lastTrace = "";

    // data 폴더에 debug 파일을 두면 겹침 그림과 자리를 남긴다(시험용).
    public static void DebugOverlay(Bitmap bmp, Rectangle bounds, IntPtr h)
    {
        if (!File.Exists(Path.Combine(dataDir, "debug"))) return;
        try
        {
            bmp.Save(Path.Combine(dataDir, "overlay.png"));
            File.WriteAllText(Path.Combine(dataDir, "overlay.txt"), bounds.X + "," + bounds.Y + "," + bounds.Width + "," + bounds.Height + " visible=" + Native.IsWindowVisible(h));
        }
        catch { }
    }

    // data 폴더에 debug 파일을 두면 말풍선을 못 찾은 줄의 그림을 남긴다(몇 장만).
    static int debugSaved;
    static void DebugRow(int[] px, int stride, Rectangle rc)
    {
        if (debugSaved >= 6 || !File.Exists(Path.Combine(dataDir, "debug"))) return;
        using (Bitmap bm = new Bitmap(rc.Width, rc.Height))
        {
            for (int y = 0; y < rc.Height; y++) for (int x = 0; x < rc.Width; x++) bm.SetPixel(x, y, Color.FromArgb(px[(rc.Top + y) * stride + rc.Left + x]));
            bm.Save(Path.Combine(dataDir, "debug-row-" + (debugSaved++) + "-" + rc.Top + ".png"));
        }
    }

    static void ShowLabels(IntPtr win, Rectangle bounds, List<Label> labels, bool dark, bool canShow, string trace = "")
    {
        int n = labels == null ? 0 : labels.Count;
        if (n != lastLabelCount || (trace != lastTrace && File.Exists(Path.Combine(dataDir, "debug")))) Log.Write("말풍선 옆 한국어 " + n + "개" + trace);
        lastLabelCount = n;
        lastTrace = trace;
        ui.BeginInvoke((MethodInvoker)delegate { overlay.Set(win, bounds, labels, dark, canShow); });
    }

    // 말풍선 글자 읽기 → 태국어면 옮기기. 최근(아래쪽) 말풍선부터.
    static void OcrLoop()
    {
        string tmp = Path.Combine(dataDir, "ocr");
        Directory.CreateDirectory(tmp);
        while (true)
        {
            KeyValuePair<string, Bitmap[]> job;
            bool mine;
            string given;
            lock (ocrJobs)
            {
                while (ocrJobs.Count == 0) Monitor.Wait(ocrJobs);
                job = ocrJobs[ocrJobs.Count - 1];
                ocrJobs.RemoveAt(ocrJobs.Count - 1);
                mine = jobMine[job.Key];
                jobMine.Remove(job.Key);
                if (jobText.TryGetValue(job.Key, out given)) jobText.Remove(job.Key);
                else given = null;
            }
            Msg m;
            lock (msgs) msgs.TryGetValue(job.Key, out m);
            if (m == null) m = new Msg();
            string file = Path.Combine(tmp, job.Key + "-4.png"), file3 = Path.Combine(tmp, job.Key + "-3.png");
            try
            {
                string text;
                bool sure = true;
                string[] r4 = null, r3 = null;
                int c4 = 0, c3 = 0;
                if (given != null) text = given; // LINE 이 알려 준 글 — 그대로 확실
                else
                {
                    job.Value[0].Save(file, System.Drawing.Imaging.ImageFormat.Png);
                    job.Value[1].Save(file3, System.Drawing.Imaging.ImageFormat.Png);
                    job.Value[0].Dispose();
                    job.Value[1].Dispose();
                    r4 = engine.Call("ocr", "", file, 30000); r3 = engine.Call("ocr", "", file3, 30000);
                    // 두 배율이 같게 읽으면 확실. 다르면 확신도가 높은 쪽인데, 그것도 90 아래면 옮기지 않는다(오역보다 안내).
                    // 둘 다 87 이상이고 한두 글자만 다르면(한쪽이 끝의 모음·성조 하나를 빠뜨림 — 'เธอทําอะไรอยู่' / 'เธอทําอะไรอย',
                    // 2026-11-04 하루에 34번 버려졌다) 확실한 것으로 보고 더 긴(덜 빠뜨린) 쪽을 쓴다.
                    string n4 = Chat.Norm(r4[0]), n3 = Chat.Norm(r3[0]);
                    bool same = n4 == n3;
                    c4 = ParseInt(r4[1]); c3 = ParseInt(r3[1]);
                    bool near = !same && Math.Min(n4.Length, n3.Length) >= 6 && Math.Min(c4, c3) >= 87 && Chat.Lev(n4, n3) <= 2;
                    text = same ? r4[0] : near ? (n4.Length >= n3.Length ? r4[0] : r3[0]) : c4 >= c3 ? r4[0] : r3[0];
                    sure = same || near || Math.Max(c4, c3) >= 90;
                    if (Debugging)
                    {
                        File.Copy(file, Path.Combine(dataDir, "debug-ocr-" + job.Key.Substring(0, 6) + ".png"), true);
                        Log.Write("읽음 " + job.Key.Substring(0, 6) + " 4배[" + r4[0] + "] " + c4 + " 3배[" + r3[0] + "] " + c3);
                    }
                }
                string ko = "", mark = "";
                int thai = Thai.Matches(text).Count;
                // 그림에서 읽은 글(26.5 까지)은 태국어 글자 인식기라 태국어만 믿는다. LINE 이 알려 준 글(26.6~)은 어느 언어든.
                bool foreign = given != null ? Foreign(text) : thai >= 2 && !HasKorean(text);
                if (foreign && !sure)
                {
                    ko = MyLang.T("글자가 흐려 확실히 못 읽었어요 — 복사하면 옮겨 줘요");
                    mark = "?";
                    Log.Write("말풍선 확실하지 않음: 4배[" + r4[0] + "] " + c4 + " / 3배[" + r3[0] + "] " + c3);
                }
                else if (foreign)
                {
                    if (mine)
                    {
                        string sent = FindSent(text);
                        if (sent != null) { ko = sent; mark = "✎"; } // 도우미로 보낸 말 — 내가 쓴 한국어 그대로
                        else { ko = engine.Call("ko", Lang, text, 12000)[0]; mark = "↩"; }
                    }
                    else ko = engine.Call("ko", Lang, text, 12000)[0]; // Lang = 막대에서 고른 상대 언어(표를 고를 때만 쓴다)
                    // 그대로 왔다 = 이미 내 말(영어 사용자의 영어, 이름) — 아무것도 덧그리지 않는다.
                    if (mark != "✎" && SameText(ko, text)) { ko = ""; mark = ""; }
                    Log.Write("말풍선 " + (mine ? "(나) " : "") + (given != null ? "" : "(그림) ") + "[" + text + "] → [" + ko + "]");
                }
                m.Thai = text;
                m.Ko = ko;
                m.Mark = mark;
                m.Done = true;
            }
            catch (Exception e)
            {
                Log.Write("말풍선 읽기 실패: " + e.Message);
                m.Ko = "";
                m.FailedAt = DateTime.Now;
                m.Done = true;
            }
            finally
            {
                try { File.Delete(file); File.Delete(file3); } catch { }
            }
        }
    }

    static int ParseInt(string s) { int n; return int.TryParse(s, out n) ? n : 0; }

    // 잘려 그린 한국어(…)는 말풍선이나 표시에 마우스를 올리면 다 보여 준다.
    static void HoverLabels(IntPtr fg)
    {
        if (!overlay.Visible || !IsLineWindow(Native.GetAncestor(fg, Native.GA_ROOT))) { hoverKey = null; return; }
        Point p = Cursor.Position;
        foreach (Label l in overlay.Labels)
        {
            if (!l.Cut || !(l.Hover.Contains(p) || l.Drawn.Contains(p))) continue;
            string key = l.Hover + l.Ko;
            if (key != hoverKey) note.Pop(l.Thai, l.Ko, p, false, false, 10000);
            hoverKey = key;
            return;
        }
        hoverKey = null;
    }

    // ---- 보낸 말 기록: 내 말풍선 옆에 내가 쓴 한국어를 붙인다 ----

    static readonly List<string[]> sentLog = new List<string[]>();

    static string SentFile { get { return Path.Combine(dataDir, "sent.tsv"); } }

    static void LoadSent()
    {
        try
        {
            foreach (string line in File.ReadAllLines(SentFile, Encoding.UTF8))
            {
                string[] p = line.Split('\t');
                if (p.Length == 2) sentLog.Add(new string[] { p[0].Replace("\\n", "\n"), p[1].Replace("\\n", "\n") });
            }
        }
        catch { }
    }

    static void AddSent(string ko, string sent)
    {
        lock (sentLog)
        {
            sentLog.Add(new string[] { ko, sent });
            if (sentLog.Count > 300) sentLog.RemoveRange(0, sentLog.Count - 300);
            try
            {
                StringBuilder sb = new StringBuilder();
                foreach (string[] e in sentLog) sb.Append(e[0].Replace("\n", "\\n")).Append('\t').Append(e[1].Replace("\n", "\\n")).Append("\r\n");
                File.WriteAllText(SentFile, sb.ToString(), Encoding.UTF8);
            }
            catch { }
        }
    }

    // 읽은 글자는 한두 글자 틀릴 수 있다 — 비슷하면(75%) 같은 말로 본다. 최근에 보낸 것부터.
    static string FindSent(string thai)
    {
        string a = Chat.Norm(thai);
        if (a.Length < 2) return null;
        lock (sentLog)
        {
            for (int i = sentLog.Count - 1; i >= 0; i--)
            {
                string b = Chat.Norm(sentLog[i][1]);
                if (b.Length == 0) continue;
                if (1.0 - (double)Chat.Lev(a, b) / Math.Max(a.Length, b.Length) >= 0.75) return sentLog[i][0];
            }
        }
        return null;
    }

    // ---- Enter ----

    static IntPtr HookCallback(int nCode, IntPtr wParam, IntPtr lParam)
    {
        if (nCode >= 0)
        {
            Native.KBDLLHOOKSTRUCT k = (Native.KBDLLHOOKSTRUCT)Marshal.PtrToStructure(lParam, typeof(Native.KBDLLHOOKSTRUCT));
            int msg = (int)wParam;
            if (k.vkCode == Native.VK_RETURN && k.dwExtraInfo != Native.MARK)
            {
                bool down = msg == Native.WM_KEYDOWN || msg == Native.WM_SYSKEYDOWN;
                if (down)
                {
                    IntPtr fg = Native.GetAncestor(Native.GetForegroundWindow(), Native.GA_ROOT);
                    if (busy && IsLineWindow(fg)) return (IntPtr)1; // 바꾸는 동안 또 누른 Enter 는 버린다
                    bool mods = Native.Down(Native.VK_SHIFT) || Native.Down(Native.VK_CONTROL) || Native.Down(Native.VK_MENU)
                        || Native.Down(Native.VK_LWIN) || Native.Down(Native.VK_RWIN);
                    if (Lang != "" && !mods && IsLineWindow(fg))
                    {
                        busy = true;
                        swallowUp = true;
                        string lang = Lang;
                        ThreadPool.QueueUserWorkItem(delegate { OnEnter(fg, lang); });
                        return (IntPtr)1;
                    }
                }
                else if (swallowUp)
                {
                    swallowUp = false;
                    return (IntPtr)1;
                }
            }
        }
        return Native.CallNextHookEx(hook, nCode, wParam, lParam);
    }

    static string ReadText(AutomationElement el)
    {
        object pat;
        string v = "";
        if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pat)) v = ((ValuePattern)pat).Current.Value ?? "";
        if (v.Length == 0 && el.TryGetCurrentPattern(TextPattern.Pattern, out pat)) v = ((TextPattern)pat).DocumentRange.GetText(-1) ?? "";
        return v.Replace("\r\n", "\n").Replace('\r', '\n').Replace((char)0x2029, (char)10).Trim();
    }

    static bool SameFocus(IntPtr win, AutomationElement el)
    {
        if (Native.GetAncestor(Native.GetForegroundWindow(), Native.GA_ROOT) != win) return false;
        try { return Automation.Compare(AutomationElement.FocusedElement, el); } catch { return false; }
    }

    static void PassEnter() { Native.Tap(Native.VK_RETURN, false); }

    static void OnEnter(IntPtr win, string lang)
    {
        Stopwatch sw = Stopwatch.StartNew(); // 구간마다 걸린 시간을 기록에 남긴다
        long tRead = 0, tMt = 0, tPaste = 0;
        bool decided = false; // 한국어를 읽은 뒤에는 실패해도 그냥 보내지 않는다(태국 친구에게 한국어가 가지 않게)
        try
        {
            AutomationElement el = AutomationElement.FocusedElement;
            if (!IsComposer(el, win))
            {
                decided = true;
                PassEnter();
                if (el != null) Log.Write("Enter: 입력칸 아님 (" + el.Current.ControlType.ProgrammaticName + " / " + el.Current.ClassName + ")");
                return;
            }
            Native.Tap(Native.VK_RIGHT, true); // 조합 중인 마지막 글자를 확정한다(끝에서는 커서가 안 움직인다)
            Thread.Sleep(40);
            string text = ReadText(el);
            tRead = sw.ElapsedMilliseconds;
            if (!MyLang.IsMine(text, lang)) { decided = true; PassEnter(); return; }
            decided = true;
            SetBusy(true);
            string[] res;
            try { res = engine.Call("to", lang, text, 12000); }
            catch (Exception e)
            {
                Log.Write("번역 실패 [" + text + "]: " + e.Message);
                Native.MessageBeep(0x10);
                ShowText("보내지 않았어요 — " + e.Message, text, true, 5000);
                return;
            }
            string outText = res[0];
            tMt = sw.ElapsedMilliseconds;
            if (!SameFocus(win, el))
            {
                Log.Write("창이 바뀌어 보내지 않음 [" + text + "]");
                ShowText("창이 바뀌어서 보내지 않았어요", text + "\n→ " + outText, true, 6000);
                return;
            }
            // +한: 바꾼 말 아래 줄에 한국어 원문 — 상대에게도 같이 가고, LINE 화면에 둘 다 남는다.
            string paste = Both ? outText + "\n" + text : outText;
            if (!PutText(el, paste))
            {
                Log.Write("입력칸 바꾸기 실패 [" + text + "] → " + outText);
                Native.MessageBeep(0x10);
                ShowText("입력칸을 바꾸지 못해 보내지 않았어요", text + "\n→ " + outText, true, 6000);
                return;
            }
            tPaste = sw.ElapsedMilliseconds;
            PassEnter();
            AddSent(text, outText);
            Log.Write("보냄 [" + text + "] → [" + outText + "] (" + res[1] + ")" + (Both ? " +한" : "")
                + string.Format(" — 읽기 {0}ms, 번역 {1}ms, 붙여넣기 {2}ms", tRead, tMt - tRead, tPaste - tMt));
            string head = MyLang.Ko ? text + "  (" + res[1] + ")" : text; // 어느 길로 옮겼는지(용어집·번역)는 한국어에서만
            Pop(head, outText, false, 4000);
            if (!string.IsNullOrEmpty(outText))
            {
                // 보낸 말을 다시 내 언어로 — 뜻이 맞게 갔는지 본다(메신저의 되옮김과 같다). 태국어만이 아니라 모든 언어.
                // 다음 Enter 는 기다리지 않는다.
                ThreadPool.QueueUserWorkItem(delegate
                {
                    try
                    {
                        string[] back = engine.Call("ko", lang, outText, 8000);
                        Pop(head, outText + "\n↩ " + back[0], false, 6000);
                    }
                    catch { }
                });
            }
        }
        catch (Exception e)
        {
            Log.Write("Enter 처리 오류: " + e.Message);
            if (!decided) PassEnter();
        }
        finally
        {
            SetBusy(false);
            busy = false;
        }
    }

    // 입력칸 글자를 통째로 바꾼다. 사람이 하듯 붙여넣기(Ctrl+A, Ctrl+V) — 클립보드는 되돌려 놓는다.
    // 붙여넣기가 안 먹으면 접근성으로 값을 넣어 본다.
    static bool PutText(AutomationElement el, string text)
    {
        IDataObject saved = null;
        ui.Invoke((MethodInvoker)delegate
        {
            saved = CopyClipboard();
            Interlocked.Exchange(ref ignoreClipUntil, DateTime.Now.AddSeconds(2).Ticks);
            SetClipboardText(text);
        });
        try
        {
            Native.Ctrl(0x41); // A
            Thread.Sleep(30);
            Native.Ctrl(0x56); // V
            for (int i = 0; i < 10; i++)
            {
                Thread.Sleep(30);
                if (Took(el, text)) return true;
            }
            object pat;
            if (el.TryGetCurrentPattern(ValuePattern.Pattern, out pat))
            {
                ((ValuePattern)pat).SetValue(text);
                Thread.Sleep(60);
                if (Took(el, text)) return true;
            }
            return false;
        }
        finally
        {
            Thread t = new Thread(delegate ()
            {
                Thread.Sleep(400); // 붙여넣기가 끝난 뒤에 되돌린다
                try
                {
                    ui.Invoke((MethodInvoker)delegate
                    {
                        Stopwatch rw = Stopwatch.StartNew();
                        Interlocked.Exchange(ref ignoreClipUntil, DateTime.Now.AddSeconds(1).Ticks);
                        RestoreClipboard(saved);
                        if (rw.ElapsedMilliseconds > 300) Log.Write("클립보드 되돌리기 " + rw.ElapsedMilliseconds + "ms");
                    });
                }
                catch { }
            });
            t.IsBackground = true;
            t.Start();
        }
    }

    static bool Took(AutomationElement el, string text)
    {
        string v = Regex.Replace(ReadText(el), "\\s+", "");
        return v.Length > 0 && v == Regex.Replace(text, "\\s+", "");
    }

    static IDataObject CopyClipboard()
    {
        try
        {
            IDataObject src = Clipboard.GetDataObject();
            if (src == null) return null;
            DataObject copy = new DataObject();
            foreach (string f in src.GetFormats(false))
            {
                try { object d = src.GetData(f, false); if (d != null) copy.SetData(f, false, d); } catch { }
            }
            return copy;
        }
        catch { return null; }
    }

    static void SetClipboardText(string text)
    {
        for (int i = 0; i < 5; i++)
        {
            try { Clipboard.SetText(text, TextDataFormat.UnicodeText); return; }
            catch (ExternalException) { Thread.Sleep(30); }
        }
    }

    static void RestoreClipboard(IDataObject saved)
    {
        for (int i = 0; i < 5; i++)
        {
            try
            {
                if (saved != null && saved.GetFormats(false).Length > 0) Clipboard.SetDataObject(saved, true);
                else Clipboard.Clear();
                return;
            }
            catch (ExternalException) { Thread.Sleep(30); }
        }
    }

    // ---- 받기: LINE 에서 복사한 태국어 ----

    static void OnClipboard()
    {
        if (!Receive || DateTime.Now.Ticks < Interlocked.Read(ref ignoreClipUntil)) return;
        if (!IsLineWindow(Native.GetAncestor(Native.GetForegroundWindow(), Native.GA_ROOT))) return;
        string text = null;
        for (int i = 0; i < 3 && text == null; i++)
        {
            try { text = Clipboard.ContainsText() ? Clipboard.GetText() : ""; }
            catch (ExternalException) { Thread.Sleep(30); }
        }
        if (string.IsNullOrEmpty(text) || !Foreign(text) || text.Length > 2000) return; // 태국어만이 아니라 내 말이 아닌 모든 언어
        // 한 번 복사에 알림이 두 번 오기도 한다(글자를 넣고 다시 확정할 때).
        if (text == lastClip && (DateTime.Now - lastClipAt).TotalSeconds < 2) return;
        lastClip = text;
        lastClipAt = DateTime.Now;
        Point at = Cursor.Position;
        ThreadPool.QueueUserWorkItem(delegate
        {
            try
            {
                string[] r = engine.Call("ko", Lang, text, 12000);
                Log.Write("받음 [" + text + "] → [" + r[0] + "] (" + r[1] + ")");
                if (SameText(r[0], text)) return; // 이미 내 말이었다
                ui.BeginInvoke((MethodInvoker)delegate { note.Pop(text.Trim(), r[0], at, false, false, 15000); });
            }
            catch (Exception e)
            {
                Log.Write("받은 말 번역 실패 [" + text + "]: " + e.Message);
                ui.BeginInvoke((MethodInvoker)delegate { note.Pop(MyLang.T("번역 실패 — " + e.Message), text.Trim(), at, false, true, 6000); });
            }
        });
    }

    // ---- 화면 ----

    // 업데이터가 새 exe 로 갈아 끼운 뒤 이 판을 끝낸다.
    public static void Quit() { ui.BeginInvoke((MethodInvoker)delegate { Application.Exit(); }); }

    static void SetBusy(bool on)
    {
        ui.BeginInvoke((MethodInvoker)delegate { bar.Busy = on; bar.Invalidate(); });
    }

    // 알림 글(우리가 쓴 한국어)을 내 언어로 띄운다. 처음 보는 글이면 옮겨질 때까지 잠깐(4초까지) 기다린다 —
    // 전에는 처음 한 번은 한국어로 떴다.
    public static void Show(string top, string main, bool error, int ms) { Say(top, main, true, error, ms); }
    // 아랫줄이 사람이 쓴 말·바꾼 말이면 옮기지 않는다(한국어로 바꿔 보낸 말을 다시 내 언어로 바꿔 보여 주지 않게).
    static void ShowText(string top, string text, bool error, int ms) { Say(top, text, false, error, ms); }

    static void Say(string top, string main, bool ours, bool error, int ms)
    {
        if (MyLang.Known(top) && (!ours || MyLang.Known(main)))
        {
            Pop(MyLang.T(top), ours ? MyLang.T(main) : main, error, ms);
            return;
        }
        ThreadPool.QueueUserWorkItem(delegate
        {
            MyLang.T(top);
            if (ours) MyLang.T(main);
            for (int i = 0; i < 40 && !(MyLang.Known(top) && (!ours || MyLang.Known(main))); i++) Thread.Sleep(100);
            Pop(MyLang.T(top), ours ? MyLang.T(main) : main, error, ms);
        });
    }

    // 보내기 알림은 막대 위에 띄운다.
    static void Pop(string top, string main, bool error, int ms)
    {
        ui.BeginInvoke((MethodInvoker)delegate
        {
            Point at = bar.Visible ? new Point(bar.Right - 300, bar.Top) : Cursor.Position;
            note.Pop(top, main, at, bar.Visible, error, ms);
        });
    }
}
