from playwright.sync_api import sync_playwright
import os
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.getenv('CHROMIUM'),args=['--no-sandbox','--enable-unsafe-swiftshader'])
 p=b.new_page(viewport={'width':1100,'height':720})
 errors=[]
 p.on('pageerror',lambda e:errors.append(str(e)))
 p.on('console',lambda e:print(e.text[:150]) if e.type=='error' else None)
 p.route('**/three.module.js',lambda route:route.fulfill(path='node_modules/three/build/three.module.js',content_type='application/javascript',headers={'Access-Control-Allow-Origin':'*'}))
 p.add_init_script(open('node_modules/iwer/build/iwer.js').read()+'\n'+
 "window.dev=new IWER.XRDevice(IWER.metaQuest3);try{dev.installRuntime({forceInstall:true})}catch(e){window.why=e.stack}")
 p.goto('http://localhost:8893/?qa')
 p.wait_for_timeout(1000)
 p.click('#enter',timeout=3000)
 p.wait_for_timeout(900)
 ev=p.evaluate
 assert ev('qa.renderer.xr.isPresenting')
 def point(x,y,z,k):
  ev('''([x,y,z])=>{
  let c=dev.controllers.right
  Object.assign(c.position,{x:.18,y:dev.position.y-.26,z:-.25})
  x-=.18;y+=.26;z+=.25
  let w=Math.hypot(x,y,z)-z,n=Math.hypot(x,y,w)
  Object.assign(c.quaternion,{x:y/n,y:-x/n,z:0,w:w/n})
  }''',[x,y,z])
  p.wait_for_timeout(500)
  if k:
   assert ev("qa.hot") == k,(k,ev('[qa.hot,qa.page,qa.controls()]'),errors)
 def btn(name='trigger'):
  for i in (1,0):
   ev(f"dev.controllers.right.updateButtonValue('{name}',{i})")
   p.wait_for_timeout(400)
 def menu(k):
  a=ev("k=>qa.controls().find(o=>o.k===k)",k)
  assert a,(k,ev('qa.page'),errors)
  point((a['x']+a['w']/2-780)*1.39/1560,(475-a['y']-a['height']/2)*1.39/1560-.12,-1.29,k)
  btn()
 def bar(n,k):
  point((n-2.5)*1.52/6,-.729,-.86,k);btn()
 def rate():
  point(.601,-.1,-1.48,'faster');btn()
 menu('begin')
 bar(5,'systems')
 menu('part-drive')
 assert ev("qa.component==='drive'")
 menu('close')
 print('Own inspection OK')
 point(*ev('qa.field.localToWorld(qa.sim.targets[0].tr.p.clone()).toArray()'),'target0')
 btn()
 assert ev('qa.sim.selected.id===1')
 rate()
 p.wait_for_function('qa.sim.selected.tr.quality>.5',timeout=12000)
 bar(1,'target')
 menu('part-array')
 assert ev('qa.sim.aim==="array"')
 menu('close')
 p.wait_for_function("!qa.sim.sight().why",timeout=12000)
 bar(2,'fire')
 p.wait_for_function("qa.sim.lastHit",timeout=14000)
 print('Hit',ev('qa.sim.lastHit'))
 assert ev('qa.sim.lastHit.part==="array"')
 btn('a-button')
 menu('brief')
 menu('level2')
 menu('begin')
 before=ev('[qa.scale,qa.table.quaternion.toArray(),qa.field.position.toArray()]')
 def grip(side,n):
  ev(f"dev.controllers.{side}.updateButtonValue('squeeze',{n})")
  p.wait_for_timeout(500)
 grip('right',1)
 ev("dev.controllers.right.position.x+=.14")
 p.wait_for_timeout(500)
 assert ev("qa.map==='pan' && qa.field.position.x!==0")
 grip('left',1)
 ev("dev.controllers.right.position.x+=.32;dev.controllers.right.position.y+=.16")
 p.wait_for_timeout(600)
 after=ev('[qa.scale,qa.table.quaternion.toArray(),qa.field.position.toArray()]')
 print('Chart',before,after)
 assert before[1]==after[1]==[0,0,0,1] and after[0]>before[0]
 assert ev('qa.own.hull.scale.x===1')
 grip('left',0);grip('right',0)
 btn('b-button')
 assert ev('qa.map==="follow"')
 bar(4,'guard');assert ev('qa.sim.pdc')
 for _ in range(3):rate()
 p.wait_for_function('qa.sim.threats.length>0',timeout=18000)
 assert ev('qa.rate===1')
 print('Automatic 1x at launch OK')
 bar(0,'Move')
 point(.24,-.61,-1.41,None);btn()
 ev('dev.controllers.right.position.y+=.12')
 p.wait_for_timeout(600)
 assert ev('qa.aim.y>1')
 btn()
 assert ev('qa.sim.ship.mode==="move"')
 assert not errors,errors
 print('PASS')
