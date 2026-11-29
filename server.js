const express = require('express');
const path = require('path');

const app = express();
const root = __dirname;
const assetsDir = path.join(root, 'shopify-theme', 'assets');
const previewDir = path.join(root, 'preview');

app.disable('x-powered-by');

app.get('/favicon.ico', (_req, res) => {
  res.status(204).end();
});

app.use('/assets', express.static(assetsDir, {
  fallthrough: false,
  index: false,
  maxAge: '1h',
  setHeaders(res, filePath) {
    if (/\.mp4$/i.test(filePath)) {
      res.setHeader('Content-Type', 'video/mp4');
      res.setHeader('Accept-Ranges', 'bytes');
    }
    if (/\.(webp|png|jpe?g|svg|mp4)$/i.test(filePath)) {
      res.setHeader('Cache-Control', 'public, max-age=86400');
    }
  }
}));

app.use(express.static(previewDir, { extensions: ['html'], index: 'index.html' }));

const port = Number(process.env.PORT) || 3000;
const host = '0.0.0.0';

app.listen(port, host, () => {
  console.log(`HairCut Gemini preview http://${host}:${port}`);
});
