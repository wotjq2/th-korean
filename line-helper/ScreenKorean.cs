// 화면 번역 — 아무 프로그램 창의 영어(등) 글자를 그 자리에 한국어로 덮어 보여 준다.
// 한국어를 지원하지 않는 프로그램(Cherry Studio 같은 것)을 위해. Ctrl+Alt+K 를 누르면 앞에 있는 창을 켜고,
// 같은 창에서 한 번 더 누르면 끈다. 다른 창에서 누르면 그 창으로 옮긴다.
// 창을 그림으로 떠서(PrintWindow — 다른 창에 가려져도 된다) 윈도우에 들어 있는 OCR(Windows.Media.Ocr)로
// 글줄과 자리를 찾고, engine.js(screen)가 헷갈린 줄을 영어 OCR 로 다시 읽어 스크립트와 같은 번역으로 옮긴다.
// 그 뒤 글줄마다 바탕색으로 덮고 한국어를 써 넣은 투명 창을 그 창 바로 위에 겹친다. 마우스는 아래 창으로 간다.
// 스크롤하면 한국어가 글줄을 따라 움직이고, 새로 나타난 줄은 곧 다시 읽어 덮는다. 같은 프로그램의 다른 창(설정·새 화면)으로
// 옮겨 가면 그 창을 따라간다. 한 번 옮긴 글줄은 기억해 두고 다시 묻지 않는다.

using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Windows.Graphics.Imaging;
using Windows.Media.Ocr;

// 창 그림 속 글 덩어리 하나(한 줄, 또는 이어지는 여러 줄). 자리는 창 왼쪽 위 기준.
class TextChunk
{
    public Rectangle Box;
    public string Text = "";
    public int LineH;
    public float Em;      // 원문 글씨 크기(픽셀) 어림
    public int Right;     // 오른쪽으로 넓혀 써도 되는 끝(바탕만 이어지는 데까지)
    public int Lines = 1;
    public Color Bg, Fg;
    public string Ko;
    public bool Trusted;  // 그 언어의 윈도우 인식기가 또렷이 읽은 글 — 엔진이 다시 읽지 않는다(일본어·중국어 …)
    public int[] Ref;     // 이 줄을 읽은 그림에서 뜬 표본 밝기(Track 이 찾는 기준) — 잠깐 지워졌다 다시 그려져도 찾게
    public DateTime Lost = DateTime.MinValue; // 이 줄 자리가 비어 보이기 시작한 때(아직 한국어를 떼지 않았다)
    public DateTime Changed = DateTime.MinValue; // 제자리에서 그림이 바뀐 때(다음에 새로 읽을 때까지 한국어를 둔다)

    // 스크롤로 위아래로 옮겨 간 같은 글줄.
    public TextChunk Moved(int dy)
    {
        TextChunk c = (TextChunk)MemberwiseClone();
        c.Box.Offset(0, dy);
        return c;
    }
}

// 대상 창 위에 겹치는 투명 창. 대상 창에 딸려 있어(owner) 다른 창이 덮으면 같이 덮이고, 내리면 같이 숨는다.
class ScreenOverlay : Form
{
    IntPtr owner = IntPtr.Zero;
    bool topmost;

    public ScreenOverlay()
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

    // owned = false: 펼친 메뉴 위에 — 메뉴는 닫히면 없어지니 딸리지 않고(딸린 창은 주인과 같이 없어진다), 늘 맨 위로.
    public void Put(IntPtr win, Rectangle bounds, Bitmap bmp, bool owned = true)
    {
        if (owned && owner != win)
        {
            owner = win;
            Native.SetWindowLongPtr(Handle, Native.GWLP_HWNDPARENT, win);
        }
        bool shown = !Visible;
        if (!Visible) Native.ShowWindow(Handle, Native.SW_SHOWNOACTIVATE);
        if (!owned)
        {
            // 새로 펼친 메뉴도 '항상 위' 맨 위에 온다 — 그릴 때마다 그보다 위로.
            topmost = true;
            Native.SetWindowPos(Handle, Native.HWND_TOPMOST, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
            shown = false;
        }
        // 대상 창이 '항상 위' 면 이 창도 맨 위여야 밑에 깔리지 않는다.
        bool top = !owned || (Native.GetWindowLongPtr(win, Native.GWL_EXSTYLE).ToInt64() & Native.WS_EX_TOPMOST) != 0;
        if (owned && top != topmost)
        {
            topmost = top;
            Native.SetWindowPos(Handle, top ? Native.HWND_TOPMOST : Native.HWND_NOTOPMOST, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
            shown = true;
        }
        if (shown && !top) PlaceAbove(win);
        IntPtr screen = Native.GetDC(IntPtr.Zero);
        IntPtr mem = Native.CreateCompatibleDC(screen);
        IntPtr hbmp = bmp.GetHbitmap(Color.FromArgb(0));
        IntPtr old = Native.SelectObject(mem, hbmp);
        Native.POINT pt = new Native.POINT { X = bounds.X, Y = bounds.Y };
        Native.SIZE sz = new Native.SIZE { W = bounds.Width, H = bounds.Height };
        Native.POINT src = new Native.POINT();
        Native.BLENDFUNCTION bf = new Native.BLENDFUNCTION { BlendOp = 0, BlendFlags = 0, SourceConstantAlpha = 255, AlphaFormat = 1 };
        if (!Native.UpdateLayeredWindow(Handle, screen, ref pt, ref sz, mem, ref src, 0, ref bf, Native.ULW_ALPHA))
            Log.Write("화면 번역 그리기 실패: " + Marshal.GetLastWin32Error());
        Native.SelectObject(mem, old);
        Native.DeleteObject(hbmp);
        Native.DeleteDC(mem);
        Native.ReleaseDC(IntPtr.Zero, screen);
    }

    // 메뉴 위 겹침 창: 메뉴(항상 위)가 다시 올라와도 그 위에 있게.
    public void KeepOnTop()
    {
        Native.SetWindowPos(Handle, Native.HWND_TOPMOST, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
    }

    // 새로 띄운 창은 모든 창 맨 위로 온다. 대상 창 바로 위 칸으로 내린다 — 대상 창을 덮은 다른 창보다는 아래.
    void PlaceAbove(IntPtr win)
    {
        IntPtr above = Native.GetWindow(win, 3); // GW_HWNDPREV
        while (above != IntPtr.Zero && (above == Handle || !Native.IsWindowVisible(above)
            || (Native.GetWindowLongPtr(above, Native.GWL_EXSTYLE).ToInt64() & Native.WS_EX_TOPMOST) != 0))
            above = Native.GetWindow(above, 3);
        Native.SetWindowPos(Handle, above, 0, 0, 0, 0, Native.SWP_NOMOVE | Native.SWP_NOSIZE | Native.SWP_NOACTIVATE);
    }
}

static class ScreenKorean
{
    [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr h, int id, uint mods, uint vk);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr h);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int n);
    [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int n);
    delegate bool EnumProc(IntPtr h, IntPtr l);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc fn, IntPtr l);
    const uint MOD_ALT = 1, MOD_CONTROL = 2, MOD_NOREPEAT = 0x4000;
    const int WM_HOTKEY = 0x312;

    class HotkeyWindow : NativeWindow
    {
        public HotkeyWindow() { CreateHandle(new CreateParams()); }
        protected override void WndProc(ref Message m)
        {
            if (m.Msg == WM_HOTKEY) Toggle();
            base.WndProc(ref m);
        }
    }

    public const string HotkeyName = "Ctrl+Alt+K";
    const int Grid = 48;       // 바뀜 비교용 칸 수(가로·세로)
    const int Tick = 250;      // 창을 다시 떠 보는 간격
    const int ReadEvery = 1200; // 화면이 계속 움직여도 이만큼마다는 새로 읽는다(새로 나타난 줄)
    static Engine engine;
    static string dataDir;
    static Control ui;
    static ScreenOverlay overlay;
    static HotkeyWindow hotkey;
    static volatile IntPtr target = IntPtr.Zero;
    static volatile uint targetPid; // 켠 창의 프로그램 — 그 프로그램의 다른 창으로 옮겨 가도 따라간다
    static volatile int gen;   // 켜고 끌 때마다 늘린다 — 늦게 끝난 읽기가 이전 창 것이면 버린다
    static OcrEngine ocr;
    static readonly Dictionary<string, string> done = new Dictionary<string, string>(); // 읽은 글자 → 한국어("" = 덮지 않음)
    static readonly Dictionary<string, KeyValuePair<DateTime, int>> emptyAt = new Dictionary<string, KeyValuePair<DateTime, int>>(); // 빈 답을 받은 때·횟수(done 과 같이 잠근다)
    static readonly JavaScriptSerializer json = new JavaScriptSerializer();
    static readonly Regex TwoLatin = new Regex("[A-Za-z].*[A-Za-z]");

    // 읽을 글자(트레이 '화면 번역 글자'): auto = 알아서(영어·로마자, 아니면 태국어), th = 태국어, latin = 영어·로마자만.
    // 이 PC 의 윈도우 OCR 은 한국어판이라 태국어를 '11.]Li하EJ가1다益ff%' 처럼 엉터리로 읽는다(2026-11-01) — 그런 줄은
    // 엔진이 태국어 OCR(Tesseract)로 다시 읽는다.
    public static string Lang = "auto";
    static readonly Regex CleanKorean = new Regex("^[가-힣ㄱ-ㆎ0-9\\s.,!?~·:;()\\[\\]<>\\-'\"/%+&@#*=…]+$");
    static readonly Regex HasHangul = new Regex("[가-힣]");
    static readonly Regex HasHan = new Regex("[぀-ヿ㐀-鿿豈-﫿]");
    static readonly Regex AsciiOnly = new Regex("^[\\x20-\\x7E]+$");

    public static void SetLang(string lang)
    {
        Lang = lang;
        lock (done) { done.Clear(); emptyAt.Clear(); } // 다른 글자로 다시 읽게
        Log.Write("화면 번역 글자: " + lang);
    }

    // 엔진에 물어볼 줄: 로마자가 둘 넘거나, (자동·태국어) 제대로 읽힌 한국어가 아닌 줄.
    // 윈도우 인식기가 또렷이 읽은 줄(Trusted)은 내 언어 글자가 아닌 글자가 더 많으면 — '開'·'設定' 같은 짧은 한자 말도.
    static readonly Regex Letter = new Regex("\\p{L}");
    static bool Worth(TextChunk c)
    {
        string t = c.Text;
        if (c.Trusted)
        {
            Regex my = MyLang.Unsure ? null : MyLang.Script; // 같은 글자를 쓰는 다른 언어(일본어 사용자의 중국어 창)도 묻는다 — 내 말이면 그대로 온다
            int all = Letter.Matches(t).Count, mine = my != null ? my.Matches(t).Count : 0;
            return all - mine >= 1 && mine < all - mine;
        }
        if (TwoLatin.IsMatch(t)) return true;
        if (Lang == "latin") return false;
        string s = t.Trim();
        // 이미 한국어인 줄은 묻지 않는다 — 내 언어가 한국어일 때만(다른 언어면 한국어 줄도 옮긴다).
        // 한자가 보이면 두 글자도 낱말이다(上传·视频·首页 — 중국 프로그램의 단추·메뉴는 거의 두 글자, 2026-11-06).
        return (s.Length >= 3 || s.Length == 2 && HasHan.IsMatch(s)) && !(MyLang.Ko && HasHangul.IsMatch(s) && CleanKorean.IsMatch(s));
    }
    static int cropNo;

    public static bool On { get { return target != IntPtr.Zero; } }

    // testProcess: 시험용 — 그 프로그램의 주 창을 바로 켠다(--screen 이름).
    public static void Start(Engine e, string data, Control uiControl, string testProcess)
    {
        engine = e;
        dataDir = data;
        ui = uiControl;
        overlay = new ScreenOverlay();
        IntPtr force = overlay.Handle;
        hotkey = new HotkeyWindow();
        if (!RegisterHotKey(hotkey.Handle, 1, MOD_CONTROL | MOD_ALT | MOD_NOREPEAT, (uint)Keys.K))
            Log.Write("화면 번역: " + HotkeyName + " 를 다른 프로그램이 이미 쓰고 있습니다");
        new Thread(Loop) { IsBackground = true }.Start();
        if (testProcess == null) return;
        // 주 창이 작은 곁 창일 수 있다(바이두 넷디스크의 '끌어다 올리기' 창) — 그 프로그램의 가장 큰 창으로.
        foreach (Process p in Process.GetProcessesByName(testProcess))
        {
            IntPtr big = LargestWindow((uint)p.Id);
            if (big == IntPtr.Zero && p.MainWindowHandle != IntPtr.Zero && Native.IsWindowVisible(p.MainWindowHandle)) big = p.MainWindowHandle;
            if (big != IntPtr.Zero) { TurnOn(big); break; }
        }
    }

    public static void Toggle()
    {
        IntPtr fg = Native.GetAncestor(Native.GetForegroundWindow(), Native.GA_ROOT);
        if (fg == IntPtr.Zero) return;
        uint pid = Pid(fg);
        if (pid == (uint)Process.GetCurrentProcess().Id) return;
        if (On && (fg == target || pid == targetPid)) Off();
        else TurnOn(fg);
    }

    static uint Pid(IntPtr h)
    {
        uint pid;
        Native.GetWindowThreadProcessId(h, out pid);
        return pid;
    }

    static void TurnOn(IntPtr win)
    {
        gen++;
        targetPid = Pid(win);
        target = win;
        HideOverlay();
        App.Show("화면 번역", MyLang.Ko ? "이 창 글자를 한국어로 바꾸는 중… (" + HotkeyName + " 한 번 더 = 끄기)" : "이 창 글자를 번역으로 바꾸는 중… (" + HotkeyName + ": 끄기)", false, 3000);
        App.RefreshTray();
        Log.Write("화면 번역 켬: " + Title(win));
    }

    public static void Off() { Off("껐습니다 — 원래 글자로 돌아갑니다"); }

    static void Off(string why)
    {
        if (target == IntPtr.Zero) return;
        gen++;
        target = IntPtr.Zero;
        HideOverlay();
        HideMenus();
        App.Show("화면 번역", why, false, 2500);
        App.RefreshTray();
        Log.Write("화면 번역 끔: " + why);
    }

    // ---- 펼친 메뉴(#32768) ----
    // 윈도우 메뉴는 프로그램이 부르면 시스템이 그 프로그램 안에 따로 띄우는 '항상 위' 창이다. PrintWindow 로 깨끗이 찍힌다
    // (시험 창으로 확인). 메뉴마다 겹침 창 하나(UI 스레드에서만 만든다), 그림이 바뀌면(마우스가 고른 줄) 다시 읽는다 —
    // 번역은 줄마다 기억해 두어 두 번째부터는 바로.
    // Sig = 마지막으로 읽은 그림, Last = 바로 앞 틱에 찍은 그림(서서히 나타나는 중인지 보려고).
    class MenuState { public int[] Sig, Last; public Rectangle Rect; public List<TextChunk> Chunks; }
    static readonly Dictionary<IntPtr, MenuState> menus = new Dictionary<IntPtr, MenuState>();
    // 메뉴 창 → 그 위 겹침 창(UI 스레드만), 닫힌 메뉴의 겹침 창은 숨겨 두었다 다시 쓴다.
    static readonly Dictionary<IntPtr, ScreenOverlay> menuOverlays = new Dictionary<IntPtr, ScreenOverlay>();
    static readonly List<ScreenOverlay> spareOverlays = new List<ScreenOverlay>();
    static int menusGen = -1;

    static string ClassOf(IntPtr h)
    {
        StringBuilder s = new StringBuilder(64);
        GetClassName(h, s, s.Capacity);
        return s.ToString();
    }

    static List<IntPtr> OpenMenus(uint pid)
    {
        List<IntPtr> list = new List<IntPtr>();
        EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            if (Native.IsWindowVisible(h) && Pid(h) == pid && ClassOf(h) == "#32768") list.Add(h);
            return true;
        }, IntPtr.Zero);
        list.Reverse(); // 위 창부터 나온다 — 먼저 펼친 메뉴(아래)부터 겹침 창 차례를 맞춘다
        return list;
    }

    // 하위 메뉴에서 한국어가 깜박이고 몇 줄은 영어로 남았다(SoftEther 'Connect' 메뉴, 2026-11-06):
    // - 메뉴는 서서히 나타난다 — 흐린 그림을 읽지 않게 두 번 잇달아 같은 그림일 때만 읽는다(Last).
    // - 겹침 창을 차례(k)로 짝지어서, 하위 메뉴가 열리고 차례가 바뀌면 다른 메뉴의 한국어를 덮어썼다 — 메뉴 창마다 하나.
    // - 메뉴 창이 다시 맨 위로 오면 한국어가 밑에 깔렸다 — 열려 있는 동안 0.25초마다 맨 위로 다시 올린다.
    static void Menus(List<IntPtr> open, int g)
    {
        foreach (IntPtr h in new List<IntPtr>(menus.Keys)) if (!open.Contains(h)) menus.Remove(h);
        foreach (IntPtr h in open)
        {
            Rectangle r = Native.WindowRect(h);
            if (r.Width < 20 || r.Height < 10) continue;
            using (Bitmap bmp = Capture(h, r, 0))
            {
                int[] px = Pixels(bmp);
                int[] sig = Signature(px, r.Width, r.Height);
                MenuState st;
                if (!menus.TryGetValue(h, out st)) { menus[h] = new MenuState { Last = sig, Rect = r }; continue; }
                bool settled = st.Rect == r && Changed(sig, st.Last) == 0;
                st.Last = sig;
                if (!settled) { st.Rect = r; continue; }
                if (st.Sig != null && Changed(sig, st.Sig) == 0) continue;
                bool first = st.Chunks == null;
                Stopwatch sw = Stopwatch.StartNew();
                List<TextChunk> chunks = Read(bmp, px, true);
                // PrintWindow 가 긴 메뉴를 가끔 글자 없는 빈 그림으로 찍는다 — 그 그림을 읽으면 0줄이 되어 한국어가 다 빠졌다가
                // 다음 그림에서 돌아왔다(하위 메뉴 깜박임). 지난번보다 줄이 크게 준 그림은 믿지 않는다(다음 그림을 기다린다).
                if (!first && chunks.Count * 10 < st.Chunks.Count * 7)
                {
                    if (App.Debugging) Log.Write("화면 번역: 메뉴 그림이 비어 보여 건너뜀 " + chunks.Count + "/" + st.Chunks.Count);
                    continue;
                }
                List<TextChunk> carried = first ? new List<TextChunk>() : Carry(st.Chunks, chunks, px, r.Width, r.Height);
                int asked = Translate(chunks, px, r.Width, r.Height, null);
                if (gen != g) return;
                if (!first) chunks = Stick(st.Chunks, chunks, false); // 고른 줄만 바뀌었으면 나머지는 그대로
                chunks.AddRange(carried);
                st.Sig = sig;
                st.Chunks = chunks;
                ShowMenu(h, r, chunks, g);
                if (first || asked > 0)
                {
                    int covered = 0;
                    foreach (TextChunk c in chunks) if (!string.IsNullOrEmpty(c.Ko)) covered++;
                    Log.Write("화면 번역: 메뉴 글줄 " + chunks.Count + " · 덮음 " + covered + " · 새로 물음 " + asked + " · 전체 " + sw.ElapsedMilliseconds + "ms");
                }
            }
        }
        List<IntPtr> live = new List<IntPtr>(open);
        ui.BeginInvoke((MethodInvoker)delegate
        {
            foreach (IntPtr h in new List<IntPtr>(menuOverlays.Keys))
            {
                ScreenOverlay o = menuOverlays[h];
                if (live.Contains(h))
                {
                    if (!o.IsDisposed && o.Visible) o.KeepOnTop();
                    continue;
                }
                if (!o.IsDisposed) { o.Hide(); spareOverlays.Add(o); }
                menuOverlays.Remove(h);
            }
        });
    }

    static void ShowMenu(IntPtr h, Rectangle r, List<TextChunk> chunks, int g)
    {
        Bitmap bmp = Draw(r.Size, chunks);
        if (App.Debugging)
        {
            try
            {
                bmp.Save(Path.Combine(dataDir, "menu-overlay.png"));
                StringBuilder s = new StringBuilder(r + "\r\n");
                foreach (TextChunk c in chunks) s.Append(c.Box).Append(" em").Append(c.Em.ToString("0.0")).Append(" bg").Append(c.Bg.ToArgb().ToString("X")).Append(" fg").Append(c.Fg.ToArgb().ToString("X")).Append(" [").Append(c.Text).Append("] → [").Append(c.Ko).Append("]\r\n");
                File.WriteAllText(Path.Combine(dataDir, "menu.txt"), s.ToString(), Encoding.UTF8);
            }
            catch { }
        }
        ui.BeginInvoke((MethodInvoker)delegate
        {
            try
            {
                if (g != gen) return;
                ScreenOverlay o;
                if (!menuOverlays.TryGetValue(h, out o) || o.IsDisposed)
                {
                    o = null;
                    while (spareOverlays.Count > 0 && o == null)
                    {
                        o = spareOverlays[spareOverlays.Count - 1];
                        spareOverlays.RemoveAt(spareOverlays.Count - 1);
                        if (o.IsDisposed) o = null;
                    }
                    if (o == null) o = new ScreenOverlay();
                    menuOverlays[h] = o;
                }
                o.Put(IntPtr.Zero, r, bmp, false);
            }
            catch (Exception e) { Log.Write("화면 번역 메뉴 겹침 창 오류: " + e.Message); }
            finally { bmp.Dispose(); }
        });
    }

    // 겹침 창만 숨긴다(UI 스레드의 Off 에서도 부른다). 메뉴 기억(menus)은 화면 번역 스레드만 만진다.
    static void HideMenus()
    {
        ui.BeginInvoke((MethodInvoker)delegate
        {
            foreach (ScreenOverlay o in menuOverlays.Values)
                if (!o.IsDisposed) { o.Hide(); spareOverlays.Add(o); }
            menuOverlays.Clear();
        });
    }

    static string Title(IntPtr win)
    {
        StringBuilder s = new StringBuilder(256);
        GetWindowText(win, s, s.Capacity);
        return s.ToString();
    }

    // ---- 창 지켜보기 ----
    // 화면이 바뀌어도(스크롤·다른 화면) 한국어를 걷지 않는다. 지난 그림의 글줄이 새 그림 어디로 옮겨 갔는지 찾아 그 자리로
    // 따라 옮기고(Track), 못 찾은 줄만 뺀다. 새로 나타난 줄은 화면이 멈추면 바로, 계속 움직이면 ReadEvery 마다 읽는다.
    // 예전에는 크게 바뀌면 한국어를 걷고 '완전히 멈추기' 를 기다렸는데, 마우스를 따라 바뀌는 강조나 움직이는 그림이
    // 있으면 끝내 다시 읽지 않아 영어로 남았다(2026-10-24 Cherry Studio, 스크롤·메뉴 이동).

    static void Loop()
    {
        int myGen = -1;
        IntPtr myWin = IntPtr.Zero;
        int[] baseSig = null, basePx = null, lastSig = null; // base = 지금 그린 한국어 자리가 맞는 그림
        Rectangle baseRect = Rectangle.Empty;
        List<TextChunk> shown = null;
        DateTime readAt = DateTime.MinValue;
        bool stale = false, told = false; // stale = 마지막으로 읽은 뒤 화면이 바뀌었다(새 줄이 있을 수 있다)
        while (true)
        {
            Thread.Sleep(Tick);
            int g = gen;
            if (target == IntPtr.Zero) continue;
            try
            {
                IntPtr win = Follow(target);
                if (win == IntPtr.Zero) continue;
                // 펼친 메뉴는 프로그램 창 밖의 따로 된 창이라 예전에는 영어 그대로였다(SoftEther VPN, 2026-11-06). 메뉴가
                // 열려 있는 동안은 메뉴만 읽고(주 창은 그대로 둔다), 닫히면 메뉴 위 한국어를 걷는다.
                if (g != menusGen) { menus.Clear(); menusGen = g; }
                List<IntPtr> open = OpenMenus(targetPid);
                if (open.Count > 0) { Menus(open, g); continue; }
                if (menus.Count > 0) { menus.Clear(); HideMenus(); }
                if (g != myGen || win != myWin)
                {
                    if (g != myGen) told = false;
                    myGen = g;
                    myWin = win;
                    baseSig = basePx = lastSig = null;
                    shown = null;
                    stale = false;
                }
                if (Native.IsIconic(win) || !Native.IsWindowVisible(win)) { HideOverlay(); baseSig = null; shown = null; continue; }
                Rectangle r = Native.WindowRect(win);
                if (r.Width < 40 || r.Height < 30) continue;
                using (Bitmap bmp = Capture(win, r))
                {
                    int[] px = Pixels(bmp);
                    int[] sig = Signature(px, r.Width, r.Height);
                    bool first = baseSig == null;
                    if (!first)
                    {
                        if (r.Size != baseRect.Size)
                        {
                            // 창 크기가 바뀌면 글줄이 다시 배치된다 — 따라갈 수 없으니 걷고 새로 읽는다.
                            HideOverlay();
                            shown = null;
                            stale = true;
                        }
                        else if (Changed(sig, baseSig) > 3) // 깜빡이는 커서처럼 몇 칸만 바뀐 것은 그대로 둔다
                        {
                            int before = shown == null ? 0 : shown.Count;
                            shown = Track(shown, basePx, px, r.Width, r.Height);
                            if (App.Debugging) Log.Write("화면 번역: 바뀐 화면 따라 옮김 " + shown.Count + "/" + before);
                            basePx = px;
                            baseSig = sig;
                            baseRect = r;
                            ShowOverlay(win, r, shown, g);
                            stale = true;
                        }
                        else if (r.Location != baseRect.Location)
                        {
                            baseRect = r;
                            ShowOverlay(win, r, shown, g);
                        }
                    }
                    bool settled = lastSig != null && Changed(sig, lastSig) <= Grid * Grid / 60;
                    lastSig = sig;
                    if (!first && !(stale && (settled || (DateTime.Now - readAt).TotalMilliseconds >= ReadEvery))) continue;
                    Stopwatch sw = Stopwatch.StartNew();
                    List<TextChunk> chunks = Read(bmp, px);
                    long ocrMs = sw.ElapsedMilliseconds;
                    // 새로 읽기는 뒤에서: 지금 보이는 한국어는 새 번역이 준비될 때까지 그대로 두고(Stick), 이번에 놓친 줄도
                    // 그림이 그대로면 둔다(Carry).
                    List<TextChunk> prev = shown;
                    List<TextChunk> carried = Carry(prev, chunks, px, r.Width, r.Height);
                    int asked = Translate(chunks, px, r.Width, r.Height, delegate
                    {
                        if (gen == g && target == win)
                        {
                            List<TextChunk> all = Stick(prev, chunks, true);
                            all.AddRange(carried);
                            ShowOverlay(win, r, all, g);
                        }
                    });
                    if (gen != g || target != win) continue;
                    chunks = Stick(prev, chunks, false);
                    chunks.AddRange(carried);
                    readAt = DateTime.Now;
                    stale = false;
                    baseSig = sig;
                    basePx = px;
                    baseRect = r;
                    shown = chunks;
                    ShowOverlay(win, r, chunks, g);
                    if (first || asked > 0 || App.Debugging)
                    {
                        int covered = 0;
                        foreach (TextChunk c in chunks) if (!string.IsNullOrEmpty(c.Ko)) covered++;
                        Log.Write("화면 번역: 글줄 " + chunks.Count + " · 덮음 " + covered + " · 새로 물음 " + asked + " · OCR " + ocrMs + "ms · 전체 " + sw.ElapsedMilliseconds + "ms");
                    }
                }
            }
            catch (Exception e)
            {
                Log.Write("화면 번역 오류: " + e);
                if (!told && gen == g) { told = true; App.Show("화면 번역 실패", e.Message, true, 6000); }
                Thread.Sleep(1500);
            }
        }
    }

    // 같은 프로그램 안에서 사용자가 지금 보는 창을 따라간다. 앞 창이 그 프로그램의 다른 창(설정·대화 상자, 화면을 바꾸며
    // 새로 만든 주 창)이면 그리로 옮기고, 보던 창이 닫히거나 숨으면 그 프로그램의 가장 큰 창으로. 프로그램이 끝났으면 끈다.
    // 예전에는 창이 사라지면 아무 말 없이 꺼져 영어로 돌아갔다.
    static IntPtr Follow(IntPtr win)
    {
        uint pid = targetPid;
        IntPtr fg = Native.GetAncestor(Native.GetForegroundWindow(), Native.GA_ROOT);
        IntPtr next = win;
        if (fg != win && fg != IntPtr.Zero && Pid(fg) == pid && Usable(fg)) next = fg;
        else if (!IsWindow(win) || !Native.IsWindowVisible(win))
        {
            next = LargestWindow(pid);
            if (next == IntPtr.Zero)
            {
                bool alive;
                try { alive = !Process.GetProcessById((int)pid).HasExited; }
                catch { alive = false; }
                if (!alive) ui.BeginInvoke((MethodInvoker)delegate { if (targetPid == pid) Off("프로그램이 닫혀 화면 번역을 껐습니다"); });
                HideOverlay();
                return IntPtr.Zero; // 잠깐 창이 없다(화면을 바꾸는 중) — 기다린다
            }
        }
        if (next != win && target == win)
        {
            target = next;
            Log.Write("화면 번역: 같은 프로그램의 다른 창으로 — " + Title(next));
        }
        return target == next ? next : IntPtr.Zero;
    }

    static bool Usable(IntPtr h)
    {
        if (!Native.IsWindowVisible(h) || Native.IsIconic(h)) return false;
        Rectangle r = Native.WindowRect(h);
        return r.Width >= 120 && r.Height >= 60;
    }

    static IntPtr LargestWindow(uint pid)
    {
        IntPtr best = IntPtr.Zero;
        long bestArea = 0;
        EnumWindows(delegate (IntPtr h, IntPtr l)
        {
            if (Pid(h) == pid && Usable(h))
            {
                Rectangle r = Native.WindowRect(h);
                long a = (long)r.Width * r.Height;
                if (a > bestArea) { bestArea = a; best = h; }
            }
            return true;
        }, IntPtr.Zero);
        return best;
    }

    // 스크롤 따라가기: 지난 그림에서 글줄 자리의 점들을 새 그림에서 위아래로 밀어 가며 찾아, 가장 가까운 같은 자리로
    // 옮긴다. 못 찾은 줄(화면 밖으로 나갔거나 글자가 바뀐 줄)은 빼서 새로 읽을 때까지 원문이 보이게 둔다.
    // 비어 보이는 줄: 그 자리에 바탕과 다른 점(글자)이 거의 없다. 상태 표시줄처럼 프로그램이 자주 다시 그리는 칸은
    // PrintWindow 가 지운 순간을 찍기도 한다(SoftEther VPN: 0.15초마다 — 20줄 ↔ 17줄을 오가며 한국어가 깜박였다,
    // 2026-11-06). 그런 줄은 KeepBlank 동안 한국어를 그대로 두고, 다시 그려지면 처음 읽은 표본(Ref)으로 되찾는다.
    // 다른 글자로 바뀐 줄은 예전처럼 바로 뗀다.
    static readonly TimeSpan KeepBlank = TimeSpan.FromMilliseconds(1500);

    static bool Blank(TextChunk c, int[] px, int w, int h)
    {
        Rectangle b = Rectangle.Intersect(c.Box, new Rectangle(0, 0, w, h));
        if (b.Width < 2 || b.Height < 2) return false;
        int bg = c.Bg.ToArgb(), ink = 0;
        for (int y = b.Top; y < b.Bottom; y++)
            for (int x = b.Left; x < b.Right; x++)
                if (Chat.Dist(px[y * w + x], bg) > 60) ink++;
        return ink * 100 < b.Width * b.Height;
    }

    // 한국어를 떼지 않고 둘 줄인가(비었고, 비어 보인 지 KeepBlank 안). 처음 비어 보인 때를 적는다.
    static bool KeepWhileBlank(TextChunk c, int[] px, int w, int h, DateTime now)
    {
        if (!Blank(c, px, w, h)) return false;
        if (c.Lost == DateTime.MinValue) c.Lost = now;
        return now - c.Lost < KeepBlank;
    }

    // 제자리에서 그림이 바뀐 줄(목록을 다시 그림·고른 줄 색·글자가 바뀜): 창이 스크롤되지 않으면 한국어를 그대로 두고
    // 다음에 새로 읽을 때 정한다(Stick) — 사용자: "원하는 언어로 변경되면 고정으로 … 움직이지 않아도 한글 영어 한글 영어"
    // (2026-11-06). 새로 읽기는 KeepChanged 안에 온다(ReadEvery 1.2초). 스크롤 중이면 예전처럼 바로 뗀다 — 화면 밖으로 나간
    // 줄 자리에 다른 글이 들어온다.
    static readonly TimeSpan KeepChanged = TimeSpan.FromMilliseconds(3000);

    static List<TextChunk> Track(List<TextChunk> chunks, int[] oldPx, int[] px, int w, int h)
    {
        List<TextChunk> kept = new List<TextChunk>();
        if (chunks == null || oldPx == null) return kept;
        DateTime now = DateTime.Now;
        int[] dys = new int[chunks.Count];
        bool scrolling = false;
        for (int i = 0; i < chunks.Count; i++)
        {
            TextChunk c = chunks[i];
            if (c.Ref == null) c.Ref = Sample(c.Box, oldPx, w, h);
            dys[i] = c.Ref == null ? int.MinValue : Shift(c.Box, c.Ref, px, w, h);
            if (dys[i] != int.MinValue && dys[i] != 0) scrolling = true;
        }
        for (int i = 0; i < chunks.Count; i++)
        {
            TextChunk c = chunks[i];
            int dy = dys[i];
            if (dy != int.MinValue)
            {
                TextChunk m = dy == 0 ? c : c.Moved(dy);
                m.Lost = m.Changed = DateTime.MinValue;
                kept.Add(m);
            }
            else if (KeepWhileBlank(c, px, w, h, now)) kept.Add(c);
            else if (!scrolling && !string.IsNullOrEmpty(c.Ko) && (c.Changed == DateTime.MinValue || now - c.Changed < KeepChanged))
            {
                if (c.Changed == DateTime.MinValue) c.Changed = now;
                kept.Add(c);
            }
            else if (App.Debugging) Log.Write("화면 번역: 뗌 [" + c.Text + "] 잉크 " + InkShare(c, px, w, h) + "%" + (scrolling ? " (스크롤)" : ""));
        }
        return kept;
    }

    // 새로 읽은 줄에 한국어가 아직 없거나(번역 기다림) 비었으면(옮길 줄이 아니라고 봤거나 번역 실패), 같은 자리의 지난 줄
    // 한국어를 이어 쓴다. 기다리는 줄은 번역이 오면 그것으로 바뀐다(그 사이 영어로 돌아가지 않게). 빈 줄은 글이 거의 같을
    // 때만(OCR 이 읽을 때마다 Status ↔ Statu5 처럼 조금씩 달랐다) — 글이 정말 바뀌었으면 새 것을 따른다.
    // pending: 번역을 기다리는 중(Ko == null) 줄도 지난 한국어를 빌린 '보여 줄 사본' 을 돌려준다. 아니면 chunks 를 고쳐 쓴다.
    static List<TextChunk> Stick(List<TextChunk> old, List<TextChunk> chunks, bool pending)
    {
        List<TextChunk> res = new List<TextChunk>(chunks.Count);
        foreach (TextChunk n in chunks)
        {
            TextChunk o = null;
            if (old != null && string.IsNullOrEmpty(n.Ko))
                foreach (TextChunk c in old)
                    if (!string.IsNullOrEmpty(c.Ko) && Overlap(c.Box, n.Box) > 0.6) { o = c; break; }
            if (o == null) { res.Add(n); continue; }
            if (n.Ko == null && pending)
            {
                TextChunk show = n.Moved(0);
                show.Ko = o.Ko;
                show.Bg = o.Bg;
                show.Fg = o.Fg;
                res.Add(show);
            }
            else if (n.Ko == "" && Similar(o.Text, n.Text))
            {
                n.Ko = o.Ko;
                res.Add(n);
            }
            else res.Add(n);
        }
        return res;
    }

    // 글자(로마자·숫자·그 밖의 글자)만 보아 거의 같은가: 편집 거리가 긴 쪽의 4분의 1 이하(적어도 1).
    static bool Similar(string a, string b)
    {
        string x = Bare(a), y = Bare(b);
        if (x.Length == 0 || y.Length == 0) return false;
        int n = x.Length, m = y.Length;
        if (Math.Abs(n - m) > Math.Max(n, m) / 4 + 1) return false;
        int[] prev = new int[m + 1], cur = new int[m + 1];
        for (int j = 0; j <= m; j++) prev[j] = j;
        for (int i = 1; i <= n; i++)
        {
            cur[0] = i;
            for (int j = 1; j <= m; j++)
                cur[j] = Math.Min(Math.Min(prev[j] + 1, cur[j - 1] + 1), prev[j - 1] + (x[i - 1] == y[j - 1] ? 0 : 1));
            int[] t = prev; prev = cur; cur = t;
        }
        return prev[m] <= Math.Max(1, Math.Max(n, m) / 4);
    }

    static string Bare(string s)
    {
        StringBuilder b = new StringBuilder();
        foreach (char ch in s ?? "") if (char.IsLetterOrDigit(ch)) b.Append(char.ToLowerInvariant(ch));
        return b.ToString();
    }

    static int InkShare(TextChunk c, int[] px, int w, int h)
    {
        Rectangle b = Rectangle.Intersect(c.Box, new Rectangle(0, 0, w, h));
        if (b.Width < 1 || b.Height < 1) return 0;
        int bg = c.Bg.ToArgb(), ink = 0;
        for (int y = b.Top; y < b.Bottom; y++)
            for (int x = b.Left; x < b.Right; x++)
                if (Chat.Dist(px[y * w + x], bg) > 60) ink++;
        return ink * 100 / (b.Width * b.Height);
    }

    // 새로 읽은 그림에 없는 지난 줄 가운데 자리가 잠깐 비었을 뿐인 줄(새 줄과 겹치지 않는)은 이어서 둔다.
    static List<TextChunk> Carry(List<TextChunk> old, List<TextChunk> fresh, int[] px, int w, int h)
    {
        List<TextChunk> carry = new List<TextChunk>();
        if (old == null) return carry;
        DateTime now = DateTime.Now;
        foreach (TextChunk c in old)
        {
            if (string.IsNullOrEmpty(c.Ko)) continue;
            bool clash = false;
            foreach (TextChunk f in fresh) if (Overlap(c.Box, f.Box) > 0.3) { clash = true; break; }
            if (clash) continue;
            // 그림이 그대로인데 이번 OCR 이 그 줄을 놓쳤을 뿐이면 그대로 둔다(시간 제한 없이).
            if (Unchanged(c, px, w, h)) { c.Changed = DateTime.MinValue; carry.Add(c); }
            else if (KeepWhileBlank(c, px, w, h, now)) carry.Add(c);
        }
        return carry;
    }

    static bool Unchanged(TextChunk c, int[] px, int w, int h)
    {
        Rectangle box = Rectangle.Intersect(c.Box, new Rectangle(0, 0, w, h));
        if (c.Ref == null || box.Width < 2 || box.Height < 2) return false;
        int[] xs, ys;
        Grid4(box, out xs, out ys);
        return c.Ref.Length == xs.Length * ys.Length && Same(px, w, h, xs, ys, c.Ref, 0, c.Ref.Length * 6);
    }

    static void Grid4(Rectangle box, out int[] xs, out int[] ys)
    {
        int cols = Math.Max(4, Math.Min(32, box.Width / 3)), rows = Math.Max(2, Math.Min(6, box.Height / 3));
        xs = new int[cols];
        ys = new int[rows];
        for (int i = 0; i < cols; i++) xs[i] = box.Left + (2 * i + 1) * box.Width / (2 * cols);
        for (int j = 0; j < rows; j++) ys[j] = box.Top + (2 * j + 1) * box.Height / (2 * rows);
    }

    // 줄 자리의 표본 밝기(줄 안의 같은 상대 자리 — 위아래로 옮겨 가도 같은 표본).
    static int[] Sample(Rectangle box, int[] px, int w, int h)
    {
        box.Intersect(new Rectangle(0, 0, w, h));
        if (box.Width < 2 || box.Height < 2) return null;
        int[] xs, ys;
        Grid4(box, out xs, out ys);
        int[] want = new int[xs.Length * ys.Length];
        for (int j = 0; j < ys.Length; j++)
            for (int i = 0; i < xs.Length; i++) want[j * xs.Length + i] = Luma(px[ys[j] * w + xs[i]]);
        return want;
    }

    static int Shift(Rectangle box, int[] want, int[] px, int w, int h)
    {
        box.Intersect(new Rectangle(0, 0, w, h));
        if (box.Width < 2 || box.Height < 2) return int.MinValue;
        int[] xs, ys;
        Grid4(box, out xs, out ys);
        if (want.Length != xs.Length * ys.Length) return int.MinValue; // 창 가장자리에서 잘린 줄
        int limit = want.Length * 6; // 점마다 밝기 차이가 평균 6 이하면 같은 글줄
        for (int k = 0; k < h; k++)
        {
            if (Same(px, w, h, xs, ys, want, k, limit)) return k;
            if (k > 0 && Same(px, w, h, xs, ys, want, -k, limit)) return -k;
        }
        return int.MinValue;
    }

    static bool Same(int[] px, int w, int h, int[] xs, int[] ys, int[] want, int dy, int limit)
    {
        if (ys[0] + dy < 0 || ys[ys.Length - 1] + dy >= h) return false;
        int sad = 0;
        for (int j = 0; j < ys.Length; j++)
        {
            int row = (ys[j] + dy) * w;
            for (int i = 0; i < xs.Length; i++)
            {
                sad += Math.Abs(Luma(px[row + xs[i]]) - want[j * xs.Length + i]);
                if (sad > limit) return false;
            }
        }
        return true;
    }

    // flag: 창은 PW_RENDERFULLCONTENT(크롬·WPF 처럼 DWM 이 그리는 창도 찍힌다). 펼친 메뉴는 0 — 메뉴를 그 방식으로 찍으면
    // 25번 중 절반 넘게 비거나 위쪽만 찍혔고(글줄 띠 0·4·14 / 18), 0 은 25번 모두 온전했다(2026-11-06, 긴 메뉴 시험).
    static Bitmap Capture(IntPtr win, Rectangle r, uint flag = Native.PW_RENDERFULLCONTENT)
    {
        Bitmap bmp = new Bitmap(r.Width, r.Height, PixelFormat.Format32bppArgb);
        using (Graphics g = Graphics.FromImage(bmp))
        {
            IntPtr dc = g.GetHdc();
            try { Native.PrintWindow(win, dc, flag); }
            finally { g.ReleaseHdc(dc); }
        }
        return bmp;
    }

    // 그림의 점들. PrintWindow 는 투명도를 비워 두기도 해서 모두 불투명으로 고쳐 둔다(OCR·확대가 검게 읽지 않게).
    static int[] Pixels(Bitmap bmp)
    {
        BitmapData d = bmp.LockBits(new Rectangle(0, 0, bmp.Width, bmp.Height), ImageLockMode.ReadWrite, PixelFormat.Format32bppArgb);
        int[] px = new int[bmp.Width * bmp.Height];
        Marshal.Copy(d.Scan0, px, 0, px.Length);
        for (int i = 0; i < px.Length; i++) px[i] |= unchecked((int)0xFF000000);
        Marshal.Copy(px, 0, d.Scan0, px.Length);
        bmp.UnlockBits(d);
        return px;
    }

    static int Luma(int c) { return (((c >> 16) & 255) * 299 + ((c >> 8) & 255) * 587 + (c & 255) * 114) / 1000; }

    // 창을 Grid×Grid 칸으로 나눈 칸마다의 평균 밝기(×10). 글자 하나만 바뀌어도 그 칸 평균이 움직인다.
    static int[] Signature(int[] px, int w, int h)
    {
        long[] sum = new long[Grid * Grid];
        int[] cnt = new int[Grid * Grid];
        for (int y = 0; y < h; y++)
        {
            int row = y * w, gy = y * Grid / h * Grid;
            for (int x = 0; x < w; x++)
            {
                int c = px[row + x], k = gy + x * Grid / w;
                sum[k] += ((c >> 16) & 255) * 3 + ((c >> 8) & 255) * 6 + (c & 255);
                cnt[k]++;
            }
        }
        int[] s = new int[Grid * Grid];
        for (int k = 0; k < s.Length; k++) s[k] = (int)(sum[k] / Math.Max(1, cnt[k]));
        return s;
    }

    static int Changed(int[] a, int[] b)
    {
        int n = 0;
        for (int i = 0; i < a.Length; i++) if (Math.Abs(a[i] - b[i]) > 15) n++;
        return n;
    }

    // ---- 글줄 찾기(윈도우 OCR) ----

    static OcrEngine MakeOcr()
    {
        Windows.Globalization.Language en = new Windows.Globalization.Language("en-US");
        OcrEngine e = OcrEngine.IsLanguageSupported(en) ? OcrEngine.TryCreateFromLanguage(en) : null;
        if (e == null) e = OcrEngine.TryCreateFromUserProfileLanguages();
        if (e == null) throw new Exception("윈도우 OCR 을 쓸 수 없습니다");
        Log.Write("화면 번역: 윈도우 OCR " + e.RecognizerLanguage.LanguageTag + " (이 PC 의 인식 언어: " + string.Join(", ", WindowsLangs()) + ")");
        return e;
    }

    // ---- 윈도우 글자 인식 언어 (방법 A, 2026-11-05 사용자: 그 나라 PC 에는 그 언어가 있다) ----
    // 윈도우는 언어마다 글자 인식(OCR)을 따로 준다 — 35개(일본어·중국어·아랍어·러시아어·폴란드어 …). 태국어·베트남어·힌디어는
    // 없어서 태국어는 엔진의 Tesseract 로 읽는다. 그 언어로 쓰는 PC 에는 보통 깔려 있고, 다른 PC 도 윈도우 설정에서 언어를
    // 더하면 생긴다(무료). 자동: 늘 쓰던 인식기(영어, 없으면 윈도우 기본 언어)로 읽고, 깔린 다른 글자(한자·가나·한글·아랍·
    // 키릴·그리스) 인식기도 같은 그림을 읽어 그 글자로 또렷이 읽힌 자리는 그쪽 글로 바꾼다(MergeOthers).
    // 직접 고르기(트레이 '화면 번역 글자' → 그 언어): 그 인식기 하나로만 읽는다(폴란드어·독일어처럼 로마자 언어의 ą·ö 도 그대로).
    static readonly Dictionary<string, OcrEngine> winEngines = new Dictionary<string, OcrEngine>();

    public static List<string> WindowsLangs()
    {
        List<string> tags = new List<string>();
        try { foreach (Windows.Globalization.Language l in OcrEngine.AvailableRecognizerLanguages) tags.Add(l.LanguageTag); }
        catch { }
        return tags;
    }

    static OcrEngine WinEngine(string tag)
    {
        lock (winEngines)
        {
            OcrEngine e;
            if (winEngines.TryGetValue(tag, out e)) return e;
            try { e = OcrEngine.TryCreateFromLanguage(new Windows.Globalization.Language(tag)); }
            catch { e = null; }
            winEngines[tag] = e;
            return e;
        }
    }

    // 그 언어가 쓰는 글자(로마자 언어는 null).
    public static Regex ScriptOfTag(string tag)
    {
        string t = (tag ?? "").ToLowerInvariant();
        string p = t.Split('-')[0];
        if (p == "ja") return new Regex("[぀-ヿ㐀-鿿]");
        if (p == "zh") return new Regex("[㐀-鿿]");
        if (p == "ko") return new Regex("[가-힣]");
        if (p == "ar" || p == "fa" || p == "ur") return new Regex("[؀-ۿ]");
        if (p == "ru" || p == "bg" || p == "uk" || p == "be" || p == "mk" || t.Contains("cyrl")) return new Regex("[Ѐ-ӿ]");
        if (p == "el") return new Regex("[Ͱ-Ͽ]");
        return null;
    }

    // 트레이 메뉴에 보일 이름(그 언어로 쓴 이름).
    public static string LangLabel(string tag)
    {
        try { return new System.Globalization.CultureInfo(tag).NativeName; }
        catch { return tag; }
    }

    static T Wait<T>(Windows.Foundation.IAsyncOperation<T> op)
    {
        while (op.Status == Windows.Foundation.AsyncStatus.Started) Thread.Sleep(5);
        if (op.Status != Windows.Foundation.AsyncStatus.Completed)
            throw new Exception("윈도우 OCR 실패" + (op.ErrorCode != null ? ": " + op.ErrorCode.Message : ""));
        return op.GetResults();
    }

    static byte[] Bytes(Bitmap b)
    {
        BitmapData d = b.LockBits(new Rectangle(0, 0, b.Width, b.Height), ImageLockMode.ReadOnly, PixelFormat.Format32bppArgb);
        byte[] buf = new byte[b.Width * b.Height * 4];
        Marshal.Copy(d.Scan0, buf, 0, buf.Length);
        b.UnlockBits(d);
        return buf;
    }

    // menu: 펼친 메뉴 — 세 배로 읽고(두 배에서는 흐린 'Disconnect' 줄을 못 찾았다, 세 배는 15줄 모두 — 2026-11-06),
    // 줄을 문단으로 잇지 않는다(메뉴 줄은 늘 한 줄; 'Import' 를 'lmport' 로 읽어 윗줄과 이어 붙었다).
    static List<TextChunk> Read(Bitmap bmp, int[] px, bool menu = false)
    {
        if (ocr == null) ocr = MakeOcr();
        int w = bmp.Width, h = bmp.Height;
        // 작은 글씨를 잘 읽게 두 배로 키워 읽는다(아주 큰 창은 그대로). 예전에는 폭 1600 까지만 키워서, 화면을 꽉 채운
        // 1936×1048 바이두 넷디스크의 12px 중국어 메뉴(全部·最近·传输·团队空间 …)를 글줄로 찾지도 못했다 — 두 배로 읽어도
        // 0.37초로 같고 찾는 줄은 51 → 60(2026-11-06). 2560×1600 넘는 창(4K 꽉 채운 창)만 그대로.
        int scale = (long)w * h <= 2560L * 1600 && Math.Max(w, h) * 2 <= OcrEngine.MaxImageDimension ? 2 : 1;
        if (menu && Math.Max(w, h) * 3 <= OcrEngine.MaxImageDimension) scale = 3;
        if (Math.Max(w, h) > OcrEngine.MaxImageDimension) throw new Exception("창이 너무 큽니다");
        int sw = w * scale, sh = h * scale;
        byte[] buf;
        if (scale == 1)
        {
            buf = new byte[px.Length * 4];
            Buffer.BlockCopy(px, 0, buf, 0, buf.Length);
        }
        else
        {
            using (Bitmap big = new Bitmap(sw, sh, PixelFormat.Format32bppArgb))
            {
                using (Graphics g = Graphics.FromImage(big))
                {
                    g.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    g.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
                    g.DrawImage(bmp, 0, 0, sw, sh);
                }
                buf = Bytes(big);
            }
        }
        SoftwareBitmap sb = SoftwareBitmap.CreateCopyFromBuffer(Windows.Security.Cryptography.CryptographicBuffer.CreateFromByteArray(buf), BitmapPixelFormat.Bgra8, sw, sh);
        List<Piece> pieces;
        try
        {
            // 직접 고른 윈도우 인식 언어면 그것 하나로(그 언어가 이 PC 에서 빠졌으면 늘 쓰던 인식기로).
            OcrEngine picked = Lang.StartsWith("win:") ? WinEngine(Lang.Substring(4)) : null;
            pieces = Pieces(picked ?? ocr, sb, scale, px, w, h, picked != null);
            if (picked == null && Lang == "auto") MergeOthers(pieces, sb, scale, px, w, h);
        }
        finally { sb.Dispose(); }
        JoinRows(pieces, px, w, h);
        List<TextChunk> chunks = new List<TextChunk>();
        foreach (Piece p in pieces)
        {
            TextChunk c = Chunk(p.Boxes, p.Texts, 0, p.Boxes.Count, p.LineH, p.Trusted);
            if (c != null) { c.Em = p.Em > 0 ? p.Em : p.LineH; c.Trusted = p.Trusted; chunks.Add(c); }
        }
        if (!menu) chunks = Paragraphs(chunks);
        // 윈도우 인식기가 글줄로 찾지도 못한 줄(힌디어·벵골어) — 직접 고른 윈도우 인식 언어·영어만 고르기에서는 하지 않는다.
        bool other = !menu && Lang != "latin" && !Lang.StartsWith("win:");
        if (other) chunks.AddRange(Missed(chunks, px, w, h));
        foreach (TextChunk c in chunks)
        {
            Colors(px, w, h, c);
            // 다른 글자로 보이는 줄은 윈도우 칸이 글줄의 일부만 잡았을 수 있다(아랍어 'فتح الملفات الأخيرة' 에서 'فتح' 가 잘렸다) —
            // 잉크를 따라 좌우·위아래(점·위아래 부호)로 넓힌다.
            if (other && Foreign(c) && Grow(c, chunks, px, w, h)) Colors(px, w, h, c);
            c.Right = RoomRight(px, w, h, c);
            c.Ref = Sample(c.Box, px, w, h);
        }
        return chunks;
    }

    // 다른 글자를 윈도우 인식기가 뒤범벅으로 읽은 줄(또는 놓친 줄) — 로마자가 글자의 3/4 아래. 엔진 foreignLike 와 같은 셈.
    // 이런 줄은 문단으로 잇지 않고(서로 다른 메뉴 줄 '저장'·'설정' 이 한 줄로 옮겨졌다), 칸을 잉크로 넓히고, 여백 둔 그림을 더 보낸다.
    static readonly Regex LatinLetter = new Regex("[A-Za-z]");
    static bool Foreign(TextChunk c)
    {
        if (c.Trusted) return false;
        string t = c.Text;
        if (t.StartsWith(MissedMark)) return true;
        if (HasHangul.IsMatch(t) && CleanKorean.IsMatch(t)) return false;
        int letters = Letter.Matches(t).Count, latin = LatinLetter.Matches(t).Count;
        return letters >= 3 && latin * 4 <= letters * 3;
    }

    // 칸을 잉크(바탕과 크게 다른 화소)를 따라 넓힌다: 좌우는 빈틈이 줄 높이의 1.5배 넘기 전까지(다른 글줄 칸은 넘지 않는다),
    // 위아래는 줄 높이의 0.6배까지(두 줄 넘는 빈 줄에서 멈춤 — 아랫줄을 먹지 않게). 넓혔으면 true.
    static bool Grow(TextChunk c, List<TextChunk> all, int[] px, int w, int h)
    {
        int bg = c.Bg.ToArgb(), fg = c.Fg.ToArgb(), lh = Math.Max(6, c.LineH);
        Rectangle b = Rectangle.Intersect(c.Box, new Rectangle(0, 0, w, h));
        if (b.Width < 2 || b.Height < 2 || Chat.Dist(bg, fg) < 80) return false;
        int top = b.Top, bot = b.Bottom, gapMax = lh * 3 / 2;
        // 글자 = 글자색에 가깝고 바탕과 먼 화소. 글자 기둥에는 바탕색 화소도 섞여 있다 — 어두운 칸의 흰 글자 옆 밝은 창 바탕은 글자색만
        // 있고 바탕색이 없어 글자가 아니다(태국어 시험 창: 칸이 창 끝까지 넓어져 'ป ขอบคุณ… ป').
        Func<int, bool> isInk = delegate (int p) { int db = Chat.Dist(p, bg); return db > 100 && Chat.Dist(p, fg) < db; };
        Func<int, bool> isBg = delegate (int p) { return Chat.Dist(p, bg) < 40; };
        Func<int, bool> col = delegate (int x)
        {
            bool ink = false, back = false;
            for (int y = top; y < bot && !(ink && back); y++) { int p = px[y * w + x]; ink |= isInk(p); back |= isBg(p); }
            return ink && back;
        };
        Func<int, bool> blocked = delegate (int x)
        {
            foreach (TextChunk o in all)
                if (o != c && x >= o.Box.Left && x < o.Box.Right && o.Box.Bottom > top && o.Box.Top < bot) return true;
            return false;
        };
        int last = b.Right - 1, first = b.Left;
        for (int x = b.Right; x < w && x - last <= gapMax; x++) { if (blocked(x)) break; if (col(x)) last = x; }
        for (int x = b.Left - 1; x >= 0 && first - x <= gapMax; x--) { if (blocked(x)) break; if (col(x)) first = x; }
        Func<int, bool> row = delegate (int y)
        {
            int n = 0, back = 0;
            for (int x = first; x <= last; x++) { int p = px[y * w + x]; if (isInk(p)) n++; else if (isBg(p)) back++; }
            return n >= 2 && back * 2 >= last - first + 1;
        };
        int grow = lh * 6 / 10, nt = top, nb = bot;
        for (int y = top - 1, ink = top; y >= 0 && top - y <= grow && ink - y <= 2; y--) if (row(y)) { nt = y; ink = y; }
        for (int y = bot, ink = bot - 1; y < h && y - bot < grow && y - ink <= 2; y++) if (row(y)) { nb = y + 1; ink = y; }
        // 위아래 이웃 글줄 칸은 넘지 않는다.
        foreach (TextChunk o in all)
        {
            if (o == c || o.Box.Right <= first || o.Box.Left > last) continue;
            if (o.Box.Bottom <= top && o.Box.Bottom > nt) nt = o.Box.Bottom;
            if (o.Box.Top >= bot && o.Box.Top < nb) nb = o.Box.Top;
        }
        Rectangle n2 = Rectangle.FromLTRB(first, nt, last + 1, nb);
        if (n2 == c.Box) return false;
        c.Box = n2;
        return true;
    }

    // ---- 윈도우 인식기가 놓친 글줄 (2026-11-19, 사용자: 일반 프로그램도 30개 언어) ----
    // 한국어 윈도우 OCR 은 힌디어·벵골어 줄(글자 위 가로줄이 이어진 글씨)을 몇 배로 키워도 글줄로 찾지 못했다. 찾은 글줄 칸 밖에서
    // 가로로 글자 획(옆 화소와 밝기가 크게 다른 곳)이 몰린 띠를 글줄 후보로 잡아, 엔진이 글자 모델로 훑어 읽게 넘긴다(engine.js
    // screenOther). 글자 이름은 없으니 그림 표본의 해시로 붙인다(MissedMark + 해시 — 그림이 바뀌면 새 줄). 사진·아이콘도 후보가
    // 될 수 있어, 글줄 모양(높이 8~60, 폭이 높이의 1.3배 넘게, 획 밀도 4~45%)만, 한 번에 8개까지.
    public const string MissedMark = "⁣";
    static List<TextChunk> Missed(List<TextChunk> found, int[] px, int w, int h)
    {
        List<TextChunk> got = new List<TextChunk>();
        if (w < 40 || h < 20) return got;
        bool[] cover = new bool[w * h];
        foreach (TextChunk c in found)
        {
            Rectangle r = Rectangle.Inflate(c.Box, 3, 3);
            r.Intersect(new Rectangle(0, 0, w, h));
            for (int y = r.Top; y < r.Bottom; y++)
                for (int x = r.Left; x < r.Right; x++) cover[y * w + x] = true;
        }
        // 획: 왼쪽 화소와 밝기 차이 80 넘게, 찾은 글줄 칸 밖.
        bool[] edge = new bool[w * h];
        int[] rowN = new int[h];
        for (int y = 0; y < h; y++)
        {
            int prev = Luma(px[y * w]);
            for (int x = 1; x < w; x++)
            {
                int i = y * w + x, l = Luma(px[i]);
                if (!cover[i] && Math.Abs(l - prev) > 80) { edge[i] = true; rowN[y]++; }
                prev = l;
            }
        }
        for (int y0 = 0; y0 < h && got.Count < 8; )
        {
            if (rowN[y0] < 4) { y0++; continue; }
            int y1 = y0;
            while (y1 + 1 < h && (rowN[y1 + 1] >= 4 || (y1 + 2 < h && rowN[y1 + 2] >= 4))) y1++;
            int bh = y1 - y0 + 1;
            int top = y0;
            y0 = y1 + 1;
            if (bh < 8 || bh > 60) continue;
            // 띠 안에서 획이 있는 기둥을 가로로 묶는다(빈칸이 띠 높이의 1.5배 넘으면 끊는다).
            int[] colN = new int[w];
            for (int y = top; y <= y1; y++)
                for (int x = 0; x < w; x++) if (edge[y * w + x]) colN[x]++;
            // 띠 높이 내내 이어진 가는 세로줄(창 테두리·구분선)은 글자가 아니다 — 미얀마어 '파일' 줄이 창 테두리와 묶여 못 읽혔다.
            for (int x = 0; x < w; x++)
            {
                if (colN[x] < bh - 1) continue;
                int x2 = x;
                while (x2 + 1 < w && colN[x2 + 1] >= bh - 1) x2++;
                if (x2 - x < 3) for (int k = x; k <= x2; k++) colN[k] = 0;
                x = x2;
            }
            for (int x = 0; x < w && got.Count < 8; )
            {
                if (colN[x] == 0) { x++; continue; }
                int x0 = x, last = x, n = 0;
                while (x < w && x - last <= bh * 3 / 2) { if (colN[x] > 0) { last = x; n += colN[x]; } x++; }
                int bw = last - x0 + 1;
                Rectangle box = new Rectangle(x0, top, bw, bh);
                double dens = n / (double)(bw * bh);
                if (bw * 10 < bh * 13 || dens < 0.04 || dens > 0.45) continue; // 폭이 높이의 1.3배 넘게(짧은 낱말 ဖိုင် 도 — 위아래 부호로 키가 크다)
                // 찾은 글줄과 겹치거나 같은 줄에 바로 이어진 조각(태국어 줄 끝 'นะคะ' 만 따로 → '예.')은 두지 않는다.
                bool hit = false;
                foreach (TextChunk c in found)
                {
                    int vy = Math.Min(c.Box.Bottom, box.Bottom) - Math.Max(c.Box.Top, box.Top);
                    int gap = Math.Max(c.Box.Left - box.Right, box.Left - c.Box.Right);
                    if (c.Box.IntersectsWith(box) || (vy * 2 >= Math.Min(c.Box.Height, bh) && gap < bh * 3)) { hit = true; break; }
                }
                if (hit) continue;
                int[] s = Sample(box, px, w, h);
                if (s == null) continue;
                uint hash = 2166136261;
                foreach (int v in s) hash = (hash ^ (uint)(v >> 3)) * 16777619;
                got.Add(new TextChunk { Box = box, Text = MissedMark + hash.ToString("x8"), LineH = bh, Em = bh * 0.72f });
            }
        }
        return got;
    }

    // 한 인식기로 그림을 읽어 낱말 덩어리로. 한 줄 안에서 글줄 높이보다 넓게 떨어진 낱말은 다른 덩어리(메뉴 칸·버튼이 한 줄로
    // 읽힌 것)로 나눈다. trusted: 그 언어 인식기가 읽은 글이라 엔진이 다시 읽지 않는다.
    static List<Piece> Pieces(OcrEngine eng, SoftwareBitmap sb, int scale, int[] px, int w, int h, bool trusted)
    {
        OcrResult res = Wait(eng.RecognizeAsync(sb));
        List<Piece> pieces = new List<Piece>();
        foreach (OcrLine line in res.Lines)
        {
            List<Rectangle> boxes = new List<Rectangle>();
            List<string> texts = new List<string>();
            List<float> ems = new List<float>();
            int lh = 0;
            foreach (OcrWord wd in line.Words)
            {
                Windows.Foundation.Rect r = wd.BoundingRect;
                Rectangle b = Rectangle.FromLTRB((int)Math.Floor(r.X / scale), (int)Math.Floor(r.Y / scale),
                    (int)Math.Ceiling((r.X + r.Width) / scale), (int)Math.Ceiling((r.Y + r.Height) / scale));
                boxes.Add(b);
                texts.Add(wd.Text);
                lh = Math.Max(lh, b.Height);
                if (Word.IsMatch(wd.Text)) ems.Add(b.Height / InkShare(wd.Text));
            }
            ems.Sort();
            float em = ems.Count > 0 ? ems[ems.Count / 2] : 0;
            Piece cur = null;
            for (int i = 0; i < boxes.Count; i++)
            {
                if (cur == null || Apart(boxes[i - 1], boxes[i], lh, px, w, h))
                {
                    cur = new Piece { LineH = lh, Em = em, Trusted = trusted };
                    pieces.Add(cur);
                }
                cur.Boxes.Add(boxes[i]);
                cur.Texts.Add(texts[i]);
            }
        }
        return pieces;
    }

    // 자동일 때: 이 PC 에 깔린 다른 글자의 윈도우 인식기(일본어·중국어·한국어·아랍어·러시아어·그리스어)로도 읽어,
    // 그 글자로 또렷이 읽힌 덩어리(그 글자가 둘 넘고 글자의 70% 넘게)는 늘 쓰던 인식기가 같은 자리에서 읽은 낱말 대신 쓴다.
    // 영어 인식기는 일본어를 엉뚱한 로마자로, 한국어 인식기는 한자·한글 부스러기로 읽는다. 여러 인식기가 같은 자리를 읽었으면
    // 제 글자 비율이 높은 쪽(한국어 글은 한국어 인식기가 거의 100%, 일본어 인식기는 한자 부스러기). 로마자 언어 인식기는
    // 영어 인식기와 겹치니 돌리지 않는다(직접 고르면 쓴다).
    static void MergeOthers(List<Piece> pieces, SoftwareBitmap sb, int scale, int[] px, int w, int h)
    {
        Regex mainScript = ScriptOfTag(ocr.RecognizerLanguage.LanguageTag);
        List<KeyValuePair<Regex, List<Piece>>> others = new List<KeyValuePair<Regex, List<Piece>>>();
        foreach (string tag in WindowsLangs())
        {
            Regex s = ScriptOfTag(tag);
            if (s == null || (mainScript != null && s.ToString() == mainScript.ToString())) continue;
            OcrEngine e = WinEngine(tag);
            if (e != null) others.Add(new KeyValuePair<Regex, List<Piece>>(s, Pieces(e, sb, scale, px, w, h, true)));
        }
        if (others.Count > 0) MergeDecide(pieces, mainScript, others);
    }

    // 고르기만(인식기 없이 시험할 수 있게 따로). pieces 를 고쳐 쓴다.
    static void MergeDecide(List<Piece> pieces, Regex mainScript, List<KeyValuePair<Regex, List<Piece>>> others)
    {
        List<KeyValuePair<Piece, double>> cands = new List<KeyValuePair<Piece, double>>();
        foreach (KeyValuePair<Regex, List<Piece>> o in others)
            foreach (Piece p in o.Value)
            {
                string t = string.Join("", p.Texts);
                int all = Letter.Matches(t).Count, own = o.Key.Matches(t).Count;
                if (own >= 2 && own * 10 >= all * 7) cands.Add(new KeyValuePair<Piece, double>(p, own / (double)all + own / 10000.0));
            }
        // 늘 쓰던 인식기가 제 글자(한국어 인식기의 한글)로 또렷이 읽은 덩어리도 겨룬다 — 한국어 글을 일본어 인식기의 한자 부스러기로
        // 바꾸지 않게. 비율이 같으면 늘 쓰던 쪽(이 PC 의 기본 언어)을 믿는다(+0.05).
        if (mainScript != null)
            foreach (Piece p in pieces)
            {
                string t = string.Join("", p.Texts);
                int all = Letter.Matches(t).Count, own = mainScript.Matches(t).Count;
                if (own >= 2 && own * 10 >= all * 7) cands.Add(new KeyValuePair<Piece, double>(p, own / (double)all + 0.05 + own / 10000.0));
            }
        if (cands.Count == 0) return;
        cands.Sort(delegate (KeyValuePair<Piece, double> a, KeyValuePair<Piece, double> b) { return b.Value.CompareTo(a.Value); });
        List<Rectangle> taken = new List<Rectangle>();
        List<Piece> add = new List<Piece>();
        foreach (KeyValuePair<Piece, double> c in cands)
        {
            Rectangle r = c.Key.Bounds;
            bool clash = false;
            foreach (Rectangle t in taken) if (Overlap(r, t) > 0.3) { clash = true; break; }
            if (clash) continue;
            taken.Add(r);
            if (!pieces.Contains(c.Key)) add.Add(c.Key); // 늘 쓰던 인식기의 덩어리가 이겼으면 그대로 둔다
        }
        if (add.Count == 0) return;
        // 이긴 다른 인식기 덩어리 자리에 있던 늘 쓰던 인식기의 낱말을 뺀다(같은 줄의 영어 낱말은 남는다).
        foreach (Piece a in add)
        {
            Rectangle r = a.Bounds;
            for (int i = pieces.Count - 1; i >= 0; i--)
            {
                Piece p = pieces[i];
                if (p.Trusted) continue;
                for (int k = p.Boxes.Count - 1; k >= 0; k--)
                {
                    Rectangle b = p.Boxes[k], x = Rectangle.Intersect(b, r);
                    if (!x.IsEmpty && x.Width * x.Height * 10 >= b.Width * b.Height * 4) { p.Boxes.RemoveAt(k); p.Texts.RemoveAt(k); }
                }
                if (p.Boxes.Count == 0) pieces.RemoveAt(i);
            }
            pieces.Add(a);
        }
        if (App.Debugging) Log.Write("화면 번역: 다른 인식 언어로 바꾼 덩어리 " + add.Count + "개");
    }

    // 겹친 넓이 / 작은 쪽 넓이.
    static double Overlap(Rectangle a, Rectangle b)
    {
        Rectangle x = Rectangle.Intersect(a, b);
        if (x.IsEmpty) return 0;
        return x.Width * (double)x.Height / Math.Max(1, Math.Min(a.Width * a.Height, b.Width * b.Height));
    }

    // 한 줄 안의 낱말 덩어리(아직 글줄로 다듬기 전).
    class Piece
    {
        public List<Rectangle> Boxes = new List<Rectangle>();
        public List<string> Texts = new List<string>();
        public int LineH;
        public float Em;
        public bool Trusted;
        public Rectangle Bounds
        {
            get
            {
                Rectangle r = Boxes[0];
                foreach (Rectangle b in Boxes) r = Rectangle.Union(r, b);
                return r;
            }
        }
    }

    // 윈도우 OCR(한국어판)은 영어 낱말을 한글로 잘못 읽은 자리에서 한 줄을 여러 줄로 끊기도 한다
    // (Show notifications on the desktop → 'on' 을 '이)' 로 읽고 세 줄로, 2026-10-24). 끊긴 'on' 은 영어 글자가 없어
    // 옮기지 않으니 그 자리만 원문으로 남았다. 같은 높이에 바로 붙은 덩어리는 다시 한 줄로 잇는다.
    // 'on' 을 아예 빠뜨리기도 해서, 빈칸이 넓어도 그 사이에 글자 획이 있으면 잇는다(Ink).
    static void JoinRows(List<Piece> pieces, int[] px, int w, int h)
    {
        for (bool joined = true; joined; )
        {
            joined = false;
            for (int a = 0; a < pieces.Count && !joined; a++)
                for (int b = 0; b < pieces.Count && !joined; b++)
                {
                    if (a == b) continue;
                    Rectangle A = pieces[a].Bounds, B = pieces[b].Bounds;
                    int lh = Math.Max(pieces[a].LineH, pieces[b].LineH), gap = B.Left - A.Right;
                    if (gap < -2 || Apart(A, B, lh, px, w, h)) continue;
                    if (Math.Abs(A.Top + A.Bottom - B.Top - B.Bottom) > lh) continue; // 가운데 높이가 반 줄 넘게 다르면 다른 줄
                    pieces[a].Boxes.AddRange(pieces[b].Boxes);
                    pieces[a].Texts.AddRange(pieces[b].Texts);
                    pieces[a].LineH = lh;
                    pieces[a].Em = Math.Max(pieces[a].Em, pieces[b].Em);
                    pieces[a].Trusted |= pieces[b].Trusted;
                    pieces.RemoveAt(b);
                    joined = true;
                }
        }
    }

    // 다른 덩어리로 나눌 만큼 떨어졌는지: 글줄 높이보다 넓은 빈칸. 다만 2.5 줄 높이까지의 빈칸에 글자 획이 있으면
    // 빠뜨린 짧은 낱말(on·a·of)이라 잇는다. 더 넓으면 아이콘(English ∨ Set up later 의 ∨)일 수 있어 나눈다.
    static bool Apart(Rectangle a, Rectangle b, int lh, int[] px, int w, int h)
    {
        int gap = b.Left - a.Right;
        if (gap <= Math.Max(10, lh * 1.2)) return false;
        if (gap > lh * 2.5) return true;
        return !Ink(px, w, h, Rectangle.FromLTRB(a.Right + 1, Math.Min(a.Top, b.Top), b.Left - 1, Math.Max(a.Bottom, b.Bottom)));
    }

    // 두 낱말 사이 빈칸에 글자 획이 있는지(빠뜨린 낱말). 메뉴 칸 사이 같은 진짜 빈칸은 바탕뿐이다.
    // 바탕 = 그 칸에서 가장 많은 색. 바탕과 크게 다른 점이 세 기둥 넘게 있어야 획으로 친다(구분선 | 하나는 아니다).
    static bool Ink(int[] px, int w, int h, Rectangle gap)
    {
        gap.Intersect(new Rectangle(0, 0, w, h));
        if (gap.Width < 3 || gap.Height < 3) return false;
        Dictionary<int, int> votes = new Dictionary<int, int>();
        int bg = 0, best = 0;
        for (int y = gap.Top; y < gap.Bottom; y++)
            for (int x = gap.Left; x < gap.Right; x++)
            {
                int p = px[y * w + x], key = p & 0xF0F0F0, n;
                votes.TryGetValue(key, out n);
                votes[key] = ++n;
                if (n > best) { best = n; bg = p; }
            }
        int cols = 0;
        for (int x = gap.Left; x < gap.Right; x++)
            for (int y = gap.Top; y < gap.Bottom; y++)
                if (Chat.Dist(px[y * w + x], bg) > 120) { cols++; break; }
        return cols >= 3;
    }

    // 글줄 오른쪽으로 바탕색만 이어지는 끝. 아이콘·단추(창의 최소화 단추 같은 것)는 글자로 읽히지 않아도 여기서 멈춘다.
    static int RoomRight(int[] px, int w, int h, TextChunk c)
    {
        int bg = c.Bg.ToArgb(), top = Math.Max(0, c.Box.Top), bottom = Math.Min(h, c.Box.Bottom);
        for (int x = c.Box.Right + 3; x < w; x++)
            for (int y = top; y < bottom; y++)
                if (Chat.Dist(px[y * w + x], bg) > 60) return x - 4;
        return w - 2;
    }

    // 낱말 상자 높이가 글씨 크기의 얼마인지: 위로 솟는 글자(대문자·b·d·l…)와 아래로 처지는 글자(g·p·y…)가
    // 있느냐에 따라 다르다. 그대로 쓰면 같은 메뉴 줄에서도 'Help' 는 크게, 'File' 은 작게 옮겨진다.
    static float InkShare(string w)
    {
        // 한자·한글·가나는 글자 칸을 거의 채운다 — 한국어 인식기가 중국어를 '수藏空r司' 처럼 읽으면 r 하나 때문에 소문자 줄(0.62)로
        // 셈해 글씨가 1.5배로 커졌다(2026-11-06).
        if (Regex.IsMatch(w, "[가-힣぀-ヿ㐀-鿿]")) return 0.9f;
        bool up = Regex.IsMatch(w, "[A-Zbdfhiklt0-9]"), down = Regex.IsMatch(w, "[gjpqy]");
        return up ? (down ? 1.12f : 0.86f) : (down ? 0.78f : 0.62f);
    }

    // 영어 글줄 양 끝의 영문·숫자 없는 낱말은 글자 옆 아이콘(☑ → ∨)을 읽은 것이다 — 덩어리에서 빼야 아이콘이 덮이지 않는다.
    static readonly Regex Word = new Regex("[A-Za-z0-9]");
    // 그 언어 인식기가 읽은 덩어리(trusted)는 글자(한자·가나·아랍 …)가 있는 낱말이면 남긴다 — '設定 Settings' 의 設定 을 빼지 않게.
    static readonly Regex AnyWord = new Regex("[\\p{L}\\p{N}]");
    static TextChunk Chunk(List<Rectangle> boxes, List<string> texts, int from, int to, int lh, bool trusted)
    {
        int latin = 0;
        for (int i = from; i < to; i++) latin += Regex.Matches(texts[i], "[A-Za-z]").Count;
        if (latin >= 3)
        {
            Regex keep = trusted ? AnyWord : Word;
            while (from < to && !keep.IsMatch(texts[from])) from++;
            while (to > from && !keep.IsMatch(texts[to - 1])) to--;
        }
        if (from >= to) return null;
        TextChunk c = new TextChunk { Box = boxes[from], Text = texts[from], LineH = lh };
        for (int i = from + 1; i < to; i++)
        {
            c.Box = Rectangle.Union(c.Box, boxes[i]);
            // 일본어·중국어는 낱말 사이를 띄우지 않는다 — 윈도우 인식기는 글자마다 낱말로 줘서 '設 定 を 開 く' 가 됐다.
            c.Text += (CjkEnd.IsMatch(c.Text) && CjkStart.IsMatch(texts[i]) ? "" : " ") + texts[i];
        }
        return c;
    }
    static readonly Regex CjkEnd = new Regex("[　-ヿ㐀-鿿！-｠]$");
    static readonly Regex CjkStart = new Regex("^[　-ヿ㐀-鿿！-｠]");

    // 문단으로 이어지는 줄(바로 아래, 왼쪽이 맞고, 글씨 크기가 같고, 다음 줄이 소문자로 시작하는 등)은 한 덩어리로
    // 옮긴다 — 줄마다 따로 옮기면 문장이 끊긴다.
    static List<TextChunk> Paragraphs(List<TextChunk> chunks)
    {
        chunks.Sort(delegate (TextChunk a, TextChunk b) { return a.Box.Top != b.Box.Top ? a.Box.Top.CompareTo(b.Box.Top) : a.Box.Left.CompareTo(b.Box.Left); });
        List<TextChunk> merged = new List<TextChunk>();
        List<Rectangle> lastLine = new List<Rectangle>();
        foreach (TextChunk c in chunks)
        {
            int k = -1;
            for (int j = merged.Count - 1; j >= 0 && k < 0; j--)
            {
                TextChunk a = merged[j];
                int gap = c.Box.Top - lastLine[j].Bottom;
                if (gap < -2 || gap > Math.Max(4, a.LineH * 0.8)) continue;
                if (Math.Abs(c.Box.Left - a.Box.Left) > Math.Max(6, a.LineH)) continue;
                if (c.LineH * 4 < a.LineH * 3 || c.LineH * 3 > a.LineH * 4) continue;
                // 뒤범벅으로 읽힌 다른 글자 줄은 '소문자로 시작' 같은 영어 문단 규칙이 맞지 않는다(미얀마어 '저장'·'설정' 줄이 이어졌다).
                if (Foreign(a) || Foreign(c)) continue;
                if (Continues(a.Text, c.Text)) k = j;
            }
            if (k < 0) { merged.Add(c); lastLine.Add(c.Box); continue; }
            merged[k].Text += " " + c.Text;
            merged[k].Box = Rectangle.Union(merged[k].Box, c.Box);
            merged[k].Lines++;
            merged[k].Trusted |= c.Trusted;
            lastLine[k] = c.Box;
        }
        return merged;
    }

    // 다음 줄이 소문자로 시작하면 이어지는 문장 — 다만 l 뒤에 모음이 아닌 글자(lmport·lnformation·lJse·lcons)는 윈도우 OCR 이
    // 첫 글자 I·U 를 l 로 읽은 것이라 새 줄이다(목록의 'Export Settings' 와 'Import Settings' 가 한 문단으로 붙었다, 2026-11-06).
    static bool Continues(string a, string b)
    {
        bool lower = Regex.IsMatch(b, "^[a-z]") && !Regex.IsMatch(b, "^l[^aeiouy\\s]");
        return lower || Regex.IsMatch(a, "[,\\-]$")
            || Regex.IsMatch(a, "\\b(the|a|an|to|of|and|or|in|for|with|on|your|is|are|be|by|from|that|this)$", RegexOptions.IgnoreCase);
    }

    // 바탕색 = 글줄 둘레에서 가장 많은 색, 글자색 = 글줄 안에서 바탕과 가장 다른 색들의 평균.
    static void Colors(int[] px, int w, int h, TextChunk c)
    {
        Rectangle ring = Rectangle.Inflate(c.Box, 3, 3);
        ring.Intersect(new Rectangle(0, 0, w, h));
        Dictionary<int, long[]> votes = new Dictionary<int, long[]>();
        long[] best = null;
        for (int i = 0; i < 2 * (ring.Width + ring.Height); i++)
        {
            int x, y;
            if (i < ring.Width) { x = ring.Left + i; y = ring.Top; }
            else if (i < 2 * ring.Width) { x = ring.Left + i - ring.Width; y = ring.Bottom - 1; }
            else if (i < 2 * ring.Width + ring.Height) { x = ring.Left; y = ring.Top + i - 2 * ring.Width; }
            else { x = ring.Right - 1; y = ring.Top + i - 2 * ring.Width - ring.Height; }
            int p = px[y * w + x];
            int key = (((p >> 16) & 255) >> 4) << 8 | (((p >> 8) & 255) >> 4) << 4 | ((p & 255) >> 4);
            long[] v;
            if (!votes.TryGetValue(key, out v)) votes[key] = v = new long[4];
            v[0]++; v[1] += (p >> 16) & 255; v[2] += (p >> 8) & 255; v[3] += p & 255;
            if (best == null || v[0] > best[0]) best = v;
        }
        c.Bg = Color.FromArgb((int)(best[1] / best[0]), (int)(best[2] / best[0]), (int)(best[3] / best[0]));
        int bg = c.Bg.ToArgb(), maxD = 0;
        for (int y = c.Box.Top; y < c.Box.Bottom; y++)
            for (int x = c.Box.Left; x < c.Box.Right; x++)
                maxD = Math.Max(maxD, Chat.Dist(px[y * w + x], bg));
        if (maxD < 60)
        {
            c.Fg = Luma(bg) > 128 ? Color.Black : Color.White;
            return;
        }
        long n = 0, R = 0, G = 0, B = 0;
        for (int y = c.Box.Top; y < c.Box.Bottom; y++)
            for (int x = c.Box.Left; x < c.Box.Right; x++)
            {
                int p = px[y * w + x];
                if (Chat.Dist(p, bg) * 10 < maxD * 7) continue;
                n++; R += (p >> 16) & 255; G += (p >> 8) & 255; B += p & 255;
            }
        c.Fg = Color.FromArgb((int)(R / n), (int)(G / n), (int)(B / n));
    }

    // ---- 옮기기 ----

    // 아직 모르는 글줄만 엔진에 묻는다. 다시 읽을 때 쓰라고 글줄마다 흰 바탕 검은 글자로 세 배 키운 그림을 같이 준다.
    // early: 아는 줄만 먼저 덮어 보이게 한다(새 줄 번역을 기다리는 동안 스크롤해 온 아는 줄까지 원문으로 두지 않게).
    static int Translate(List<TextChunk> chunks, int[] px, int w, int h, Action early)
    {
        List<TextChunk> ask = new List<TextChunk>();
        HashSet<string> asking = new HashSet<string>();
        lock (done)
        {
            DateTime now = DateTime.Now;
            foreach (TextChunk c in chunks)
            {
                string ko;
                KeyValuePair<DateTime, int> e;
                // 빈 답(옮기지 않음·번역 실패)은 15초 뒤 두 번까지 다시 묻는다 — 한꺼번에 묻다 번역이 비어 온 메뉴 줄이 영어로
                // 굳었다(SoftEther 메뉴, 2026-11-06). 상표·숫자처럼 늘 빈 줄은 세 번 묻고 만다.
                bool retry = done.TryGetValue(c.Text, out ko) && ko == "" && emptyAt.TryGetValue(c.Text, out e)
                    && e.Value < 3 && (now - e.Key).TotalSeconds >= 15;
                if (ko != null && !retry && done.ContainsKey(c.Text)) c.Ko = ko;
                else if (!Worth(c)) c.Ko = "";
                else if (asking.Add(c.Text)) ask.Add(c);
            }
        }
        if (ask.Count > 0 && early != null) early();
        for (int i = 0; i < ask.Count; i += 60)
        {
            List<TextChunk> part = ask.GetRange(i, Math.Min(60, ask.Count - i));
            List<Dictionary<string, object>> items = new List<Dictionary<string, object>>();
            foreach (TextChunk c in part)
            {
                Dictionary<string, object> it = new Dictionary<string, object>();
                it["t"] = c.Text;
                if (c.Trusted) it["w"] = true; // 그대로 옮긴다(영어·태국어 인식기로 다시 읽으면 한자·가나가 깨진다)
                else
                {
                    // 다른 글자로 보이는 줄은 흰 여백(30)을 두른 1.5배·3배 그림도 — 크메르·라오·미얀마어는 여백 둔 1.5배가 가장 정확했다
                    // (6줄 시험: 라오어 글자 오류 7 → 3, 확신도 30~70 → 77~96). 엔진이 그 언어로 읽을 때 쓴다.
                    List<string> pads = Foreign(c) ? new List<string>() : null;
                    it["f"] = SaveCrop(px, w, h, c, pads);
                    if (pads != null && pads.Count == 2) { it["f2"] = pads[0]; it["f3"] = pads[1]; }
                }
                it["n"] = c.Lines;
                items.Add(it);
            }
            // 직접 고른 윈도우 인식 언어(win:…)는 엔진이 태국어로 다시 읽어 볼 일이 없다 — 영어·로마자 줄만 다듬게.
            string[] r = engine.Call("screen", Lang.StartsWith("win:") ? "latin" : Lang, json.Serialize(items), 60000);
            object[] outs = (object[])json.DeserializeObject(r[0]);
            lock (done)
            {
                if (done.Count > 5000) { done.Clear(); emptyAt.Clear(); }
                for (int k = 0; k < part.Count && k < outs.Length; k++)
                {
                    Dictionary<string, object> d = (Dictionary<string, object>)outs[k];
                    string got = d.ContainsKey("k") && d["k"] != null ? d["k"].ToString() : "";
                    string text = part[k].Text;
                    KeyValuePair<DateTime, int> e;
                    if (got == "") emptyAt[text] = new KeyValuePair<DateTime, int>(DateTime.Now, emptyAt.TryGetValue(text, out e) ? e.Value + 1 : 1);
                    else emptyAt.Remove(text);
                    // 다시 물었는데 또 비었으면 지난 답(있었다면)을 지우지 않는다.
                    string had;
                    if (got != "" || !done.TryGetValue(text, out had)) done[text] = got;
                    if (App.Debugging) Log.Write("화면 글줄 [" + part[k].Text + "] → [" + d["s"] + "] → [" + done[part[k].Text] + "]");
                }
            }
        }
        lock (done)
        {
            foreach (TextChunk c in chunks)
            {
                if (c.Ko != null) continue;
                string ko;
                c.Ko = done.TryGetValue(c.Text, out ko) ? ko : "";
            }
        }
        return ask.Count;
    }

    // 밝기를 늘여 바탕 → 흰색, 글자 → 검은색(어두운 테마도 같게). 밝기가 비슷하면 바탕과의 색 차이로.
    // padded: 주면 흰 여백(30)을 두른 그림 둘을 더 만들어 넣는다 — 세 배 그림을 반으로 줄인 것(1.5배)과 세 배 그대로. 오프라인 시험과
    // 같은 만드는 법이다(화면에서 바로 1.5배로 키우면 크메르어 '저장' 이 두 글자 틀렸다).
    static string SaveCrop(int[] px, int w, int h, TextChunk c, List<string> padded = null)
    {
        // 태국어일 수 있는 줄은 위아래를 넉넉히 — 윈도우 OCR 의 칸이 글자 위아래의 점·꼬리(ั ี ุ ู ่ ้)를 잘랐다.
        int padY = Lang == "latin" || AsciiOnly.IsMatch(c.Text) ? 4 : 4 + c.LineH * 35 / 100;
        Rectangle r = Rectangle.Inflate(c.Box, 4, padY);
        r.Intersect(new Rectangle(0, 0, w, h));
        int bg = c.Bg.ToArgb(), lb = Luma(bg), lf = Luma(c.Fg.ToArgb()), maxD = 1;
        for (int y = r.Top; y < r.Bottom; y++)
            for (int x = r.Left; x < r.Right; x++) maxD = Math.Max(maxD, Chat.Dist(px[y * w + x], bg));
        int[] g = new int[r.Width * r.Height];
        for (int y = 0; y < r.Height; y++)
            for (int x = 0; x < r.Width; x++)
            {
                int p = px[(r.Top + y) * w + r.Left + x];
                int v = Math.Abs(lb - lf) >= 40 ? (Luma(p) - lf) * 255 / (lb - lf) : 255 - Chat.Dist(p, bg) * 255 / maxD;
                v = Math.Max(0, Math.Min(255, v));
                g[y * r.Width + x] = unchecked((int)0xFF000000) | v << 16 | v << 8 | v;
            }
        string dir = Path.Combine(dataDir, "ocr");
        Directory.CreateDirectory(dir);
        string file = Path.Combine(dir, "screen-" + (cropNo++ % 200) + ".png");
        using (Bitmap small = new Bitmap(r.Width, r.Height, PixelFormat.Format32bppArgb))
        {
            BitmapData d = small.LockBits(new Rectangle(0, 0, r.Width, r.Height), ImageLockMode.WriteOnly, PixelFormat.Format32bppArgb);
            Marshal.Copy(g, 0, d.Scan0, g.Length);
            small.UnlockBits(d);
            using (Bitmap big = new Bitmap(r.Width * 3, r.Height * 3, PixelFormat.Format32bppArgb))
            {
                using (Graphics gr = Graphics.FromImage(big))
                {
                    gr.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                    gr.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
                    gr.DrawImage(small, 0, 0, big.Width, big.Height);
                }
                big.Save(file, ImageFormat.Png);
                if (padded != null)
                    foreach (int pct in new[] { 50, 100 })
                    {
                        const int margin = 30;
                        int bw = Math.Max(1, big.Width * pct / 100), bh = Math.Max(1, big.Height * pct / 100);
                        using (Bitmap pad = new Bitmap(bw + 2 * margin, bh + 2 * margin, PixelFormat.Format32bppArgb))
                        {
                            using (Graphics gr = Graphics.FromImage(pad))
                            {
                                gr.Clear(Color.White);
                                gr.InterpolationMode = System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                                gr.PixelOffsetMode = System.Drawing.Drawing2D.PixelOffsetMode.HighQuality;
                                gr.DrawImage(big, margin, margin, bw, bh);
                            }
                            string pf = Path.Combine(dir, "screen-" + (cropNo++ % 200) + ".png");
                            pad.Save(pf, ImageFormat.Png);
                            padded.Add(pf);
                        }
                    }
            }
        }
        return file;
    }

    // ---- 그리기 ----

    // 글줄 자리를 바탕색으로 덮고 한국어를 쓴다. 한 줄은 오른쪽 빈자리까지 넓히고, 그래도 넘치면 글씨를 조금(75%까지)
    // 줄인다. 문단은 그 너비 안에서 띄어쓰기마다 줄을 바꾼다.
    static Bitmap Draw(Size size, List<TextChunk> chunks)
    {
        Bitmap bmp = new Bitmap(size.Width, size.Height, PixelFormat.Format32bppArgb);
        Rectangle all = new Rectangle(Point.Empty, size);
        using (Graphics g = Graphics.FromImage(bmp))
        using (StringFormat one = new StringFormat(StringFormat.GenericTypographic))
        using (StringFormat many = new StringFormat(StringFormat.GenericTypographic))
        {
            one.FormatFlags |= StringFormatFlags.NoWrap;
            g.Clear(Color.Transparent);
            g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
            foreach (TextChunk c in chunks)
            {
                if (string.IsNullOrEmpty(c.Ko)) continue;
                Rectangle b = Rectangle.Inflate(c.Box, 2, 2);
                bool multi = c.Lines > 1;
                StringFormat sf = multi ? many : one;
                // 한 줄은 오른쪽 빈 바탕(다음 글줄·아이콘 앞)까지는 넓혀 써도 된다 — 그 안에 들어가면 줄이지 않는다.
                int room = c.Right;
                foreach (TextChunk o in chunks)
                    if (o != c && o.Box.Left >= c.Box.Right && o.Box.Top < c.Box.Bottom && o.Box.Bottom > c.Box.Top) room = Math.Min(room, o.Box.Left - 4);
                room = Math.Max(b.Width, room - b.X);
                float em = Math.Max(10f, Math.Min(48f, c.Em)), min = Math.Max(10f, em * (multi ? 0.7f : 0.75f));
                Font f;
                SizeF need;
                string text = c.Ko;
                while (true)
                {
                    f = new Font("Malgun Gothic", em, GraphicsUnit.Pixel);
                    if (multi) text = Wrap(g, c.Ko, f, b.Width, sf);
                    need = g.MeasureString(text, f, PointF.Empty, sf);
                    if ((multi ? need.Height <= b.Height + 2 : need.Width <= room) || em <= min) break;
                    f.Dispose();
                    em -= 1f;
                }
                Rectangle cover = b;
                int nh = (int)Math.Ceiling(need.Height) + 2;
                if (!multi)
                {
                    cover.Width = Math.Max(b.Width, (int)Math.Ceiling(need.Width) + 6);
                    if (nh > b.Height) { cover.Y -= (nh - b.Height) / 2; cover.Height = nh; }
                }
                else if (nh > b.Height) cover.Height = nh;
                cover.Intersect(all);
                using (SolidBrush bg = new SolidBrush(c.Bg)) g.FillRectangle(bg, cover);
                float ty = multi ? b.Y + 1 : cover.Y + (cover.Height - need.Height) / 2f;
                RectangleF tr = new RectangleF(b.X + 2, ty, need.Width + 4, need.Height + 2);
                using (SolidBrush fg = new SolidBrush(c.Fg)) g.DrawString(text, f, fg, tr, sf);
                f.Dispose();
            }
        }
        return bmp;
    }

    // 한국어는 띄어쓰기에서 줄을 바꾼다(GDI+ 는 낱말 가운데서도 끊는다: 언제든 / 지).
    static string Wrap(Graphics g, string text, Font f, int width, StringFormat sf)
    {
        StringBuilder all = new StringBuilder();
        string line = "";
        foreach (string w in text.Split(' '))
        {
            string next = line.Length == 0 ? w : line + " " + w;
            if (line.Length > 0 && g.MeasureString(next, f, PointF.Empty, sf).Width > width)
            {
                all.Append(line).Append('\n');
                line = w;
            }
            else line = next;
        }
        return all.Append(line).ToString();
    }

    static string lastDrawn = ""; // 시험용: 보이는 한국어 줄이 바뀔 때만 적는다(깜박임 찾기)

    static void ShowOverlay(IntPtr win, Rectangle r, List<TextChunk> chunks, int g)
    {
        if (chunks == null) return;
        Bitmap bmp = Draw(r.Size, chunks);
        if (App.Debugging)
        {
            List<string> ko = new List<string>();
            foreach (TextChunk c in chunks) if (!string.IsNullOrEmpty(c.Ko)) ko.Add(c.Ko);
            ko.Sort(StringComparer.Ordinal);
            string now = string.Join(" | ", ko);
            if (now != lastDrawn)
            {
                Log.Write("화면 번역: 보이는 한국어 " + ko.Count + "줄 — " + now);
                lastDrawn = now;
            }
            try
            {
                bmp.Save(Path.Combine(dataDir, "screen-overlay.png"));
                StringBuilder s = new StringBuilder(r + "\r\n");
                foreach (TextChunk c in chunks) s.Append(c.Box).Append(" h").Append(c.LineH).Append(" em").Append(c.Em.ToString("0.0")).Append(" x").Append(c.Lines).Append(" [").Append(c.Text).Append("] → [").Append(c.Ko).Append("]\r\n");
                File.WriteAllText(Path.Combine(dataDir, "screen.txt"), s.ToString(), Encoding.UTF8);
            }
            catch { }
        }
        ui.BeginInvoke((MethodInvoker)delegate
        {
            try
            {
                if (g != gen || target != win) return;
                if (overlay.IsDisposed) overlay = new ScreenOverlay();
                overlay.Put(win, r, bmp);
            }
            catch (Exception e)
            {
                Log.Write("화면 번역 겹침 창 오류: " + e.Message);
                overlay = new ScreenOverlay();
            }
            finally { bmp.Dispose(); }
        });
    }

    static void HideOverlay()
    {
        ui.BeginInvoke((MethodInvoker)delegate { if (!overlay.IsDisposed && overlay.Visible) overlay.Hide(); });
    }
}
