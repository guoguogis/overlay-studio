import net from "node:net";

/**
 * Vite treats `port: 0` as unset and falls back to 5173, so these checks died on
 * any machine already serving that port. Ask the OS for a free port instead.
 */
export function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once("error", reject);
    probe.listen(0, "127.0.0.1", () => {
      const { port } = probe.address();
      probe.close((error) => (error ? reject(error) : resolve(port)));
    });
  });
}
