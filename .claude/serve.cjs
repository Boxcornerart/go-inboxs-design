// Local preview server only. Not part of the website; do not deploy.
const http = require('http');
const fs = require('fs');
const path = require('path');

const root = path.resolve(__dirname, '..');
const port = 8080;
const types = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp',
  '.jpg': 'image/jpeg', '.png': 'image/png', '.ttf': 'font/ttf', '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml', '.json': 'application/json'
};

http.createServer((req, res) => {
  const notFound = () => { res.writeHead(404); res.end('Not found'); };
  let name;
  try { name = decodeURIComponent(req.url.split('?')[0]); } catch { return notFound(); }
  if (name.endsWith('/')) name += 'index.html';
  const file = path.join(root, name);
  const relative = path.relative(root, file);
  if (relative.startsWith('.') || path.isAbsolute(relative)) return notFound();
  fs.readFile(file, (error, data) => {
    if (error) return notFound();
    res.writeHead(200, {
      'Content-Type': types[path.extname(file).toLowerCase()] || 'application/octet-stream',
      'Cache-Control': 'no-store'
    });
    res.end(data);
  });
}).listen(port, '127.0.0.1', () => console.log(`http://localhost:${port}`));
