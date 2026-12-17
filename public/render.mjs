import * as T from './three.mjs';
import {makeGallery,fallback} from './scene-gallery.mjs?v=4.4.2-r2';
import {makeTitanium} from './scene-titanium.mjs?v=4.4.2-r2';
export {CENTER,TRAVEL,gate,exit,RING_AT,PASS_TIME,trajectory} from './scene-gallery.mjs?v=4.4.2-r2';
export {fallback};
export const APPEARANCES=Object.freeze({
 marble:'白大理石亮金',olive:'橄榄石绿 × 浅砂岩',titanium:'深舱钛芯'
});
export const defaultAppearance='marble';
export const validAppearance=id=>Object.hasOwn(APPEARANCES,id)?id:defaultAppearance;
// Three authored scenes, one canvas, one WebGL context. No scene is re-created by a user switch.
export function renderer(canvas,initial='marble'){
 const gl=new T.WebGLRenderer({canvas,alpha:true,antialias:true,powerPreference:'high-performance'});
 gl.setClearColor(0x000000,0);
 gl.toneMapping=T.ACESFilmicToneMapping;gl.transmissionResolutionScale=.81;
 gl.shadowMap.enabled=true;gl.shadowMap.type=T.PCFSoftShadowMap;
 const scenes={marble:makeGallery(canvas,gl,'marble'),olive:makeGallery(canvas,gl,'olive'),titanium:makeTitanium(canvas,gl)};
 let current=validAppearance(initial),prepared;
 function setAppearance(id){current=validAppearance(id);}
 function frame(world,active,stage,close){
  const next=scenes[current];
  gl.toneMappingExposure=next.exposure;
  next.render(world,active,stage,close);
  if(canvas.dataset.renderedAppearance!==current)canvas.dataset.renderedAppearance=current;
 }
 // Preload GL programs and first buffer/shadow use before enabling the draw control. Keep the temporary pixels off the visible canvas.
 function prepare(world){
  if(prepared)return prepared;
  prepared=(async()=>{
   for(const {scene,camera,exposure} of Object.values(scenes)){
    gl.toneMappingExposure=exposure;
    try{await gl.compileAsync(scene,camera)}catch{gl.compile(scene,camera)}
   }
   const scratch=new T.WebGLRenderTarget(8,8,{depthBuffer:true});
   const previous=gl.getRenderTarget();
   try{
    gl.setRenderTarget(scratch);
    for(const view of Object.values(scenes)){gl.toneMappingExposure=view.exposure;view.render(world,false,0,false);}
   }finally{gl.setRenderTarget(previous);scratch.dispose();}
  })();
  return prepared;
 }
 return Object.assign(frame,{setAppearance,prepare});
}
