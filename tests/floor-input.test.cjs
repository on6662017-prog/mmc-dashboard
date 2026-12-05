const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const path=require('node:path');
const html=fs.readFileSync(path.join(__dirname,'../index.html'),'utf8');
const input=html.slice(html.indexOf('  function bindFloorScene('),html.indexOf('  /* End floor scene input. */'));
function fixture(pointer=true){
  const handlers={},opened=[];
  const window={scrollY:0,PointerEvent:pointer?function(){}:undefined};
  const context={window,Date,Math};vm.createContext(context);vm.runInContext(input,context);
  context.bindFloorScene({addEventListener:(name,fn)=>handlers[name]=fn},(floor,keyboard)=>opened.push({floor,keyboard}));
  const b={dataset:{sceneFloor:'3'},isConnected:true};
  const event=(props={})=>({target:{closest:()=>b},clientX:100,clientY:120,pointerId:1,pointerType:'touch',isPrimary:true,cancelable:true,preventDefault(){this.prevented=true},...props});
  return {handlers,opened,window,event,b};
}
test('one finger tap opens floor once, even with a compatibility click',()=>{
  const f=fixture();f.handlers.pointerdown(f.event());f.handlers.pointerup(f.event());f.handlers.click(f.event({detail:1}));
  assert.deepEqual(f.opened,[{floor:'3',keyboard:false}]);
});
test('a swipe or page scroll does not open a floor',()=>{
  const f=fixture();f.handlers.pointerdown(f.event());f.handlers.pointerup(f.event({clientY:180}));
  f.handlers.pointerdown(f.event());f.window.scrollY=25;f.handlers.pointerup(f.event());assert.equal(f.opened.length,0);
});
test('cancelled touch and a different pointer cannot activate a floor',()=>{
  const f=fixture();f.handlers.pointerdown(f.event());f.handlers.pointercancel();f.handlers.pointerup(f.event());
  f.handlers.pointerdown(f.event());f.handlers.pointerup(f.event({pointerId:2}));assert.equal(f.opened.length,0);
});
test('mouse click and keyboard activation remain available',()=>{
  const f=fixture();f.handlers.click(f.event({detail:1}));f.handlers.click(f.event({detail:0}));
  assert.deepEqual(f.opened,[{floor:'3',keyboard:false},{floor:'3',keyboard:true}]);
});
test('touch-event fallback works without PointerEvent support',()=>{
  const f=fixture(false);const touch={clientX:100,clientY:120,identifier:7};
  f.handlers.touchstart(f.event({touches:[touch]}));f.handlers.touchend(f.event({changedTouches:[touch]}));
  assert.deepEqual(f.opened,[{floor:'3',keyboard:false}]);
});
