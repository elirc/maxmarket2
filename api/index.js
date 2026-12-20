// Vercel entry point: runs the same Express API as server.js as a serverless function.
// Vercel's file system is read-only apart from /tmp, and /tmp is wiped whenever the
// function instance is recycled, so data here is for demos only. For data that must
// last, run `npm start` on a host with a persistent disk (see README).
import express from 'express'
import { createApi } from '../api.js'

process.env.COOKIE_SECURE ??= '1'
const {ADMIN_TOKEN, REPORT_HIDE_AFTER} = process.env
const app = express()
app.disable('x-powered-by')
// Vercel sets X-Forwarded-For itself, so the first address is the real client.
app.set('trust proxy', true)
app.use((req,res,next)=>{ res.set({'X-Content-Type-Options':'nosniff','Cache-Control':'no-store'}); next() })
app.use('/api', createApi(process.env.DB_PATH || '/tmp/farmlink.sqlite', process.env.DEMO !== '0', {adminToken:ADMIN_TOKEN, hideAfter:REPORT_HIDE_AFTER}))
app.use((req,res)=>res.status(404).type('text/plain').send('Not found.'))
app.use((err,req,res,next)=>{
  if (res.headersSent) return next(err)
  const status = Number(err.status || err.statusCode) || 500
  const code = status>=400 && status<600 ? status : 500
  if (code>=500) console.error(err)
  res.status(code).type('text/plain').send(code===404 ? 'Not found.' : code<500 ? 'Bad request.' : 'Something went wrong. Please try again.')
})

export default app
