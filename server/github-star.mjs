import {execFile} from 'node:child_process';
import {access} from 'node:fs/promises';
import {constants} from 'node:fs';
import {join, isAbsolute} from 'node:path';

export const TARGET_REPOSITORY='polluxjoel/obsidian-ssq-lab';
const ENDPOINT='https://api.github.com/user/starred/polluxjoel/obsidian-ssq-lab';
export function githubArguments(method){
 if(method!=='GET'&&method!=='PUT')throw Error('Unsupported local action');
 return ['api','--hostname','github.com','--include','--silent','--method',method,
  '-H','Accept: application/vnd.github+json','-H','X-GitHub-Api-Version: 2026-03-10',
  ...(method==='PUT'?['-H','Content-Length: 0']:[]),ENDPOINT];
}
// Never forward ambient credentials, alternate endpoints, debug, proxy, TLS overrides or CI configuration.
export function githubEnvironment(source=process.env){
 const keep=new Set(['SYSTEMROOT','SYSTEMDRIVE','WINDIR','PROGRAMDATA','PROGRAMFILES','PROGRAMFILES(X86)','USERPROFILE',
  'HOMEDRIVE','HOMEPATH','APPDATA','LOCALAPPDATA','HOME','XDG_CONFIG_HOME','XDG_RUNTIME_DIR','DBUS_SESSION_BUS_ADDRESS','TEMP','TMP','TMPDIR','PATH','LANG','LC_ALL']);
 const clean=Object.fromEntries(Object.entries(source).filter(([k,v])=>keep.has(k.toUpperCase())&&typeof v==='string'));
 return {...clean,NO_COLOR:'1',DO_NOT_TRACK:'1',GIT_TERMINAL_PROMPT:'0',
  GH_PROMPT_DISABLED:'1',GH_NO_UPDATE_NOTIFIER:'1',GH_NO_EXTENSION_UPDATE_NOTIFIER:'1',GH_TELEMETRY:'disabled'};
}
async function localBinary(){
 const options=process.platform==='win32'
  ? [process.env.ProgramFiles,process.env['ProgramFiles(x86)']].filter(v=>v&&isAbsolute(v)).map(dir=>join(dir,'GitHub CLI','gh.exe'))
  : ['/usr/local/bin/gh','/usr/bin/gh','/opt/homebrew/bin/gh'];
 for(const bin of new Set(options)){try{await access(bin,constants.X_OK);return bin;}catch{}}
 return null;
}
export function interpretCli(error,stdout='',stderr=''){
 if(error?.code==='ENOENT'||error?.code==='EACCES')return {kind:'missing-cli'};
 if(error?.killed||error?.signal)return {kind:'connection'};
 if(error?.code===4)return {kind:'auth-required'};
 if(error&&error.code!==1)return {kind:'connection'};
 const first=String(stdout).match(/^HTTP\/(?:1\.[01]|2(?:\.0)?|3(?:\.0)?)\s+([1-5]\d\d)\b/m);
 if(first){const status=Number(first[1]);return error&&status<300?{kind:'connection'}:{kind:'http',status};}
 if(/gh auth login|not logged in|authentication required|could not find.*authentication/i.test(String(stderr)))return {kind:'auth-required'};
 return {kind:'connection'};
}
export function createGitHubStar({findBinary=localBinary, invoke=execFile, env=process.env}={}){
 function call(binary,method){
  return new Promise(resolve=>{
   invoke(binary,githubArguments(method),{env:githubEnvironment(env),windowsHide:true,shell:false,timeout:35000,maxBuffer:32768,encoding:'utf8'},(err,out,stderr)=>resolve(interpretCli(err,out,stderr)));
  });
 }
 return async function star(){
  const exe=await findBinary();
  if(!exe)return 'missing-cli';
  const before=await call(exe,'GET');
  if(before.kind!=='http')return before.kind;
  if(before.status===204)return 'already-starred';
  if(before.status===401)return 'auth-required';
  if(before.status===403||before.status===429)return 'blocked';
  if(before.status!==404)return 'connection';
  const result=await call(exe,'PUT');
  if(result.kind!=='http')return result.kind;
  if(result.status===204)return 'starred';
  if(result.status===401)return 'auth-required';
  if(result.status===403||result.status===429)return 'blocked';
  if(result.status===404)return 'repo-unavailable';
  return 'connection';
 };
}
