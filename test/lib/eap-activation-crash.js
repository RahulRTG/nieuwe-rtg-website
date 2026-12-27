/* Test-only process crash around the real activation rename. */
'use strict';
const fs=require('node:fs'),path=require('node:path'),rename=fs.renameSync;
fs.renameSync=function(from,to){
  const activation=path.basename(from)==='.eap-restore-block';
  if(activation&&process.env.EAP_TEST_ACTIVATION_FAULT==='before')process.kill(process.pid,'SIGKILL');
  const result=rename.call(fs,from,to);
  if(activation&&process.env.EAP_TEST_ACTIVATION_FAULT==='after')process.kill(process.pid,'SIGKILL');
  return result;
};
