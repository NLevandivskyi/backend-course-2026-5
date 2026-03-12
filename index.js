const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { Command } = require('commander');
const superagent = require('superagent');
const program = new Command();
program
  .requiredOption('-h, --host <address>', 'address of the server')
  .requiredOption('-p, --port <number>', 'port of the server')
  .requiredOption('-c, --cache <path>', 'directory for cached files')
  .parse(process.argv);

const { host, port, cache } = program.opts();
async function prepareCache() {
  try {
    await fs.access(cache);
  } catch {
    await fs.mkdir(cache, { recursive: true });
  }
}
const server = http.createServer(async (req, res) => {
  const statusCode = req.url.slice(1);
  const filePath = path.join(cache, `${statusCode}.jpg`);
  if (!/^\d+$/.test(statusCode)) {
    res.writeHead(400, { 'Content-Type': 'text/plain' });
    return res.end('Invalid HTTP status code format');
  }
  try {
    switch (req.method) {
      case 'GET':
        try {
          const data = await fs.readFile(filePath);
          res.writeHead(200, { 'Content-Type': 'image/jpeg' });
          res.end(data);
        } catch (err) {

          try {
            const response = await superagent.get(`https://http.cat/${statusCode}`);
            const imageBuffer = response.body;

            await fs.writeFile(filePath, imageBuffer); 
            res.writeHead(200, { 'Content-Type': 'image/jpeg' });
            res.end(imageBuffer);
          } catch (fetchErr) {
            res.writeHead(404, { 'Content-Type': 'text/plain' });
            res.end('Not Found on http.cat');
          }
        }
        break;

      case 'PUT':
        const chunks = [];
        for await (const chunk of req) {
          chunks.push(chunk);
        }
        const buffer = Buffer.concat(chunks);
        await fs.writeFile(filePath, buffer);
        res.writeHead(201, { 'Content-Type': 'text/plain' });
        res.end('Created/Updated in cache');
        break;

      case 'DELETE':
        try {
          await fs.unlink(filePath);
          res.writeHead(200, { 'Content-Type': 'text/plain' });
          res.end('Deleted from cache');
        } catch {
          res.writeHead(404, { 'Content-Type': 'text/plain' });
          res.end('File not found in cache');
        }
        break;

      default:
        res.writeHead(405, { 'Content-Type': 'text/plain' });
        res.end('Method Not Allowed');
    }
  } catch (error) {
    res.writeHead(500, { 'Content-Type': 'text/plain' });
    res.end('Internal Server Error');
  }
});
prepareCache().then(() => {
  server.listen(port, host, () => {
    console.log(`Server running at http://${host}:${port}/ (Cache: ${cache})`);
  });
});