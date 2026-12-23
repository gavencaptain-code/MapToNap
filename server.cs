using System;
using System.Collections.Generic;
using System.IO;
using System.Net;
using System.Text;
using System.Threading;

class LandNapServer {
    static readonly HashSet<string> ALLOWED_TDT_LAYERS = new HashSet<string>(StringComparer.Ordinal) {
        "img_w", "cia_w", "vec_w", "cva_w", "ter_w"
    };

    static void Main(string[] args) {
        ServicePointManager.SecurityProtocol = (SecurityProtocolType)3072 | SecurityProtocolType.Tls11 | SecurityProtocolType.Tls;
        ServicePointManager.DefaultConnectionLimit = 32;

        int port = args.Length > 0 ? int.Parse(args[0]) : 8890;
        string root = AppDomain.CurrentDomain.BaseDirectory;
        if (args.Length > 1 && Directory.Exists(args[1])) root = Path.GetFullPath(args[1]);

        HttpListener listener = new HttpListener();
        string prefix = "http://127.0.0.1:" + port + "/";
        listener.Prefixes.Add(prefix);
        listener.Start();
        Console.WriteLine("LANDNAP_SERVER_READY " + prefix + " ROOT=" + root);

        while (true) {
            try {
                HttpListenerContext ctx = listener.GetContext();
                ThreadPool.QueueUserWorkItem(_ => Handle(ctx, root));
            } catch (Exception ex) {
                Console.Error.WriteLine("ERR: " + ex.Message);
            }
        }
    }

    static Dictionary<string, string> ParseQuery(string rawQuery) {
        var map = new Dictionary<string, string>(StringComparer.Ordinal);
        if (string.IsNullOrEmpty(rawQuery)) return map;
        string q = rawQuery.TrimStart('?');
        foreach (string part in q.Split('&')) {
            if (string.IsNullOrEmpty(part)) continue;
            int idx = part.IndexOf('=');
            if (idx > 0) {
                map[Uri.UnescapeDataString(part.Substring(0, idx))] = Uri.UnescapeDataString(part.Substring(idx + 1));
            }
        }
        return map;
    }

    static byte[] FetchTiandituTile(string layer, int x, int y, int l, string tk, string referer, out string contentType, out int statusCode) {
        contentType = "image/jpeg";
        statusCode = 502;
        int shard = Math.Abs(x + y) % 8;
        string target = string.Format(
            "https://t{0}.tianditu.gov.cn/DataServer?T={1}&x={2}&y={3}&l={4}&tk={5}",
            shard, layer, x, y, l, Uri.EscapeDataString(tk)
        );
        HttpWebRequest req = (HttpWebRequest)WebRequest.Create(target);
        req.Method = "GET";
        req.Timeout = 6000;
        req.ReadWriteTimeout = 6000;
        req.UserAgent = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/126.0.0.0 Safari/537.36";
        req.Referer = referer;
        req.Accept = "image/avif,image/webp,image/apng,image/*,*/*;q=0.8";
        try {
            using (HttpWebResponse resp = (HttpWebResponse)req.GetResponse()) {
                statusCode = (int)resp.StatusCode;
                if (!string.IsNullOrEmpty(resp.ContentType)) contentType = resp.ContentType;
                using (Stream st = resp.GetResponseStream())
                using (MemoryStream ms = new MemoryStream()) {
                    st.CopyTo(ms);
                    return ms.ToArray();
                }
            }
        } catch (WebException wex) {
            HttpWebResponse errResp = wex.Response as HttpWebResponse;
            if (errResp != null) {
                statusCode = (int)errResp.StatusCode;
                errResp.Close();
            }
            return null;
        }
    }

    static void HandleTdtTileProxy(HttpListenerContext ctx) {
        ctx.Response.Headers.Add("Access-Control-Allow-Origin", "*");
        var qs = ParseQuery(ctx.Request.Url.Query);
        string layer, xs, ys, ls, tk;
        int x, y, l;
        if (!qs.TryGetValue("T", out layer) || !ALLOWED_TDT_LAYERS.Contains(layer) ||
            !qs.TryGetValue("x", out xs) || !int.TryParse(xs, out x) ||
            !qs.TryGetValue("y", out ys) || !int.TryParse(ys, out y) ||
            !qs.TryGetValue("l", out ls) || !int.TryParse(ls, out l) || l < 0 || l > 18 ||
            !qs.TryGetValue("tk", out tk) || string.IsNullOrWhiteSpace(tk) || tk.Length > 64) {
            ctx.Response.StatusCode = 400;
            byte[] bad = Encoding.UTF8.GetBytes("Invalid parameters");
            ctx.Response.OutputStream.Write(bad, 0, bad.Length);
            ctx.Response.Close();
            return;
        }

        string ctype;
        int code;
        byte[] data = FetchTiandituTile(layer, x, y, l, tk.Trim(), "https://map.tianditu.gov.cn/", out ctype, out code);
        if (data == null && (code == 403 || code == 418)) {
            data = FetchTiandituTile(layer, x, y, l, tk.Trim(), "http://127.0.0.1:8890/", out ctype, out code);
        }
        if (data == null || data.Length == 0 || ctype.IndexOf("text", StringComparison.OrdinalIgnoreCase) >= 0) {
            ctx.Response.StatusCode = 502;
            byte[] err = Encoding.UTF8.GetBytes("Upstream TDT tile failed (" + code + ")");
            ctx.Response.OutputStream.Write(err, 0, err.Length);
            ctx.Response.Close();
            return;
        }

        ctx.Response.Headers.Add("Cache-Control", "public, max-age=86400");
        ctx.Response.ContentType = ctype;
        ctx.Response.ContentLength64 = data.Length;
        ctx.Response.OutputStream.Write(data, 0, data.Length);
        ctx.Response.Close();
    }

    static void Handle(HttpListenerContext ctx, string root) {
        try {
            string urlPath = Uri.UnescapeDataString(ctx.Request.Url.AbsolutePath.TrimStart('/'));
            if (string.Equals(urlPath, "api/tdt-tile", StringComparison.OrdinalIgnoreCase)) {
                HandleTdtTileProxy(ctx);
                return;
            }
            if (string.IsNullOrEmpty(urlPath)) urlPath = "index.html";
            string filePath = Path.GetFullPath(Path.Combine(root, urlPath.Replace('/', Path.DirectorySeparatorChar)));

            ctx.Response.Headers.Add("Access-Control-Allow-Origin", "*");
            ctx.Response.Headers.Add("Cache-Control", "no-cache");

            if (!filePath.StartsWith(root, StringComparison.OrdinalIgnoreCase) || !File.Exists(filePath)) {
                ctx.Response.StatusCode = 404;
                byte[] msg = Encoding.UTF8.GetBytes("Not Found: " + urlPath);
                ctx.Response.OutputStream.Write(msg, 0, msg.Length);
                ctx.Response.Close();
                return;
            }

            string ext = Path.GetExtension(filePath).ToLowerInvariant();
            ctx.Response.ContentType = GetMime(ext);
            byte[] bytes = File.ReadAllBytes(filePath);
            ctx.Response.ContentLength64 = bytes.Length;
            ctx.Response.OutputStream.Write(bytes, 0, bytes.Length);
            ctx.Response.Close();
        } catch {
            try { ctx.Response.StatusCode = 500; ctx.Response.Close(); } catch {}
        }
    }

    static string GetMime(string ext) {
        switch (ext) {
            case ".html": return "text/html; charset=utf-8";
            case ".css": return "text/css; charset=utf-8";
            case ".js": return "application/javascript; charset=utf-8";
            case ".json": case ".geojson": return "application/json; charset=utf-8";
            case ".svg": return "image/svg+xml";
            case ".png": return "image/png";
            case ".jpg": case ".jpeg": return "image/jpeg";
            case ".webp": return "image/webp";
            default: return "application/octet-stream";
        }
    }
}
