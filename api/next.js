/* Vercel Serverless Function adapter for the Node.js backend in ../server.js.
   The webhook and poll URLs keep the same paths; Vercel rewrites /next.js -> /api/next.
*/
'use strict';

const { handleRequest } = require('../server.js');

async function readRawBody(req) {
    if (req.body !== undefined && req.body !== null) {
        if (typeof req.body === 'string') return req.body;
        if (Buffer.isBuffer(req.body)) return req.body.toString('utf8');
        // Vercel may have pre-parsed JSON or form data; reconstruct what we can.
        if (typeof req.body === 'object') {
            const contentType = (req.headers['content-type'] || req.headers['Content-Type'] || '').toLowerCase();
            if (contentType.includes('application/x-www-form-urlencoded')) {
                return new URLSearchParams(req.body).toString();
            }
            return JSON.stringify(req.body);
        }
        return String(req.body);
    }
    let data = '';
    try {
        req.setEncoding('utf8');
    } catch (e) { /* ignore */ }
    for await (const chunk of req) { data += chunk; }
    return data;
}

module.exports = async function (req, res) {
    let url;
    try {
        const host = req.headers.host || 'localhost';
        const proto = req.headers['x-forwarded-proto'] || 'https';
        url = new URL(req.url, proto + '://' + host);
    } catch (e) {
        res.writeHead(400);
        res.end('Bad URL');
        return;
    }

    let bodyText = '';
    if (req.method === 'POST' || req.method === 'PUT' || req.method === 'PATCH' || (req.method === 'GET' && url.searchParams.has('webhook'))) {
        bodyText = await readRawBody(req);
    }

    await handleRequest(req, res, url, bodyText);
};
