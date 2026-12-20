import express from 'express'
import { mkdirSync } from 'node:fs'
import { createApi } from './api.js'

const dev = process.argv.includes('--dev')
const app = express()
app.disable('x-powered-by')
// Behind a TLS proxy set TRUST_PROXY (e.g. 1 or loopback) so rate limits see the client address.
const proxy = process.env.TRUST_PROXY
if (proxy) app.set('trust proxy', /^\d+$/.test(proxy) ? Number(proxy) : proxy)
const csp = ["default-src 'self'","script-src 'self'","style-src 'self' 'unsafe-inline'","img-src 'self' data: blob:","font-src 'self' data:","connect-src 'self'","object-src 'none'","base-uri 'self'","form-action 'self'","frame-ancestors 'none'"].join('; ')
app.use((req,res,next)=>{
  res.set({
    'X-Content-Type-Options':'nosniff',
    'Referrer-Policy':'same-origin',
    'X-Frame-Options':'DENY',
    'Cross-Origin-Opener-Policy':'same-origin',
    'Permissions-Policy':'camera=(), microphone=(), geolocation=(), payment=(), usb=()'
  })
  // Vite dev mode injects inline scripts, so the CSP only applies to the built app.
  if (!dev) res.set('Content-Security-Policy',csp)
  if (process.env.COOKIE_SECURE === '1') res.set('Strict-Transport-Security','max-age=15552000')
  next()
})
mkdirSync('data', {recursive:true})
const {ADMIN_TOKEN, REPORT_HIDE_AFTER} = process.env
if (ADMIN_TOKEN && ADMIN_TOKEN.length < 16) console.warn('ADMIN_TOKEN is shorter than 16 characters, so the moderation routes stay off.')
if (REPORT_HIDE_AFTER && !/^\d+$/.test(REPORT_HIDE_AFTER.trim())) console.warn('REPORT_HIDE_AFTER is not a whole number; using 3.')
const api = createApi(process.env.DB_PATH || 'data/farmlink.sqlite', process.env.DEMO !== '0', {adminToken:ADMIN_TOKEN, hideAfter:REPORT_HIDE_AFTER})
console.log(api.hideAfter ? `Reported listings are hidden after ${api.hideAfter} reports, pending operator review.` : 'Auto-hiding of reported listings is off (it needs ADMIN_TOKEN so an operator can review).')
app.use('/api', api)
if (dev) {
  const { createServer } = await import('vite')
  const vite = await createServer({server:{middlewareMode:true, fs:{deny:['.env','.env.*','*.{crt,pem}','**/.git/**','**/data/**','**/*.sqlite*']}},appType:'spa'})
  app.use(vite.middlewares)
} else {
  app.use(express.static('dist'))
  app.get('/{*splat}', (_,res)=>res.sendFile('index.html',{root:'dist'}))
}
// Last stop: short plain-text pages, never Express's default stack trace (which
// leaks absolute paths). The security headers set above stay on the response.
app.use((req,res)=>res.status(404).type('text/plain').send('Not found.'))
app.use((err,req,res,next)=>{
  if (res.headersSent) return next(err)
  const status = Number(err.status || err.statusCode) || 500
  const code = status>=400 && status<600 ? status : 500
  if (code>=500) console.error(err)
  res.status(code).type('text/plain').send(code===404 ? 'Not found.' : code<500 ? 'Bad request.' : 'Something went wrong. Please try again.')
})
function listen(port) {
  const server = app.listen(port, process.env.HOST || '127.0.0.1')
  server.once('listening',()=>console.log('FarmLink running at http://localhost:'+port))
  server.once('error',error=>{
    if (error.code==='EADDRINUSE' && !process.env.PORT && port<5192) return listen(port+1)
    throw error
  })
}
listen(Number(process.env.PORT || 5182))
