// Runs the Express server (server.js) as a Netlify Function
const serverless=require('serverless-http');
const app=require('../../server.js');
exports.handler=serverless(app,{binary:false});
