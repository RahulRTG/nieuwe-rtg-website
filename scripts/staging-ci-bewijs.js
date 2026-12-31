#!/usr/bin/env node
'use strict';
/* Bind de CI-meting aan de exacte bron; dit geeft geen productievrijgave. */
const fs=require('node:fs'),cp=require('node:child_process');
const start=JSON.parse(fs.readFileSync('.release/staging-runner.json'));
const proof=JSON.parse(fs.readFileSync('.release/staging-bewijs.json'));
const clean=require('./lib/stempel').eisSchoneBoom('stagingbewijs');
if(cp.execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim()!==start.commit||
  !['sqlite','postgres'].includes(start.opslag)||
  proof.omgeving?.opslag!=='geisoleerde-'+start.opslag+'-staging'||
  (start.opslag==='postgres'&&(proof.omgeving.eigenDatabase!==true||proof.databaseVerwijderd!==true))||
  !clean.ok||proof.bron.commit!==start.commit||proof.bron.boomVuil!==false||
  !proof.geslaagd||!proof.tijdelijkeDataVerwijderd||!Number.isFinite(Date.parse(proof.gestart))||
  !Number.isFinite(Date.parse(start.startedAt))||Date.parse(proof.gestart)<Date.parse(start.startedAt))
  throw Error('Onvolledig, gewijzigd of niet passend stagingbewijs');
console.log('Exacte stagingrepetitie geslaagd; geen productievrijgave.');
