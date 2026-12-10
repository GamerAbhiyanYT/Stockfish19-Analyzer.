import com.gamerabhiyan.stockfish.EngineBridge;
import java.util.*;
import java.util.concurrent.*;

/** Uji jembatan JNI di Linux: handshake UCI, setoption, isready, perintah tak dikenal. */
public class HostTest {
    public static void main(String[] a) throws Exception {
        BlockingQueue<String> q = new LinkedBlockingQueue<>();
        EngineBridge.setListener(new EngineBridge.Listener() {
            public void onLine(String l) { q.add(l); }
            public void onClosed() { q.add("<<CLOSED>>"); }
        });
        if (!EngineBridge.start("/tmp/stockfish")) throw new RuntimeException("start gagal");
        if (!EngineBridge.start("/tmp/stockfish")) throw new RuntimeException("start kedua harus idempoten");

        String banner = q.poll(10, TimeUnit.SECONDS);
        System.err.println("BANNER : " + banner);
        if (banner == null || !banner.startsWith("Stockfish")) throw new RuntimeException("banner salah");

        EngineBridge.send("uci");
        List<String> options = new ArrayList<>();
        String l;
        while ((l = q.poll(10, TimeUnit.SECONDS)) != null && !l.equals("uciok")) {
            if (l.startsWith("option ")) options.add(l);
            else System.err.println("UCI    : " + l);
        }
        if (l == null) throw new RuntimeException("uciok tidak datang");
        System.err.println("OPTIONS: " + options.size());
        for (String o : options) System.err.println("   " + o);

        EngineBridge.send("setoption name MultiPV value 3");
        EngineBridge.send("setoption name Threads value 2");
        EngineBridge.send("setoption name Hash value 64");
        EngineBridge.send("isready");
        String r;
        while ((r = q.poll(10, TimeUnit.SECONDS)) != null && !r.equals("readyok"))
            System.err.println("isready: (info) " + r);
        if (r == null) throw new RuntimeException("readyok tidak datang");
        System.err.println("isready -> readyok");

        EngineBridge.send("position startpos moves e2e4 e7e5");
        EngineBridge.send("d");
        String line; int n = 0; boolean fen = false;
        while ((line = q.poll(3, TimeUnit.SECONDS)) != null) {
            n++;
            if (line.startsWith("Fen:")) { System.err.println("d      : " + line); fen = true; }
            if (line.startsWith("Checkers")) break;
        }
        System.err.println("baris keluaran 'd': " + n + ", fen=" + fen);
        System.err.println("HOST TEST OK");
        Runtime.getRuntime().halt(0);
    }
}
