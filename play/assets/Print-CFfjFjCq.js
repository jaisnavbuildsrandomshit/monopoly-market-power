import{C as e,Pn as t,Rn as n,Tt as r}from"./index-BaYyK2Tg.js";import{A as i,U as a,Yt as o,ar as s,j as c,no as l,ta as u}from"./three.core-DbXhRA8X.js";import{p as d}from"./model-BjG7udyz.js";import{c as f,f as p}from"./events-e51d7528.esm-BQGNE3DT.js";import{c as m,f as h,h as g,l as _,m as v,p as y,s as b,t as x}from"./InkEffect-Bd40kB1U.js";var S=n(t(),1),C=e();function w({color:e,at:t=[.5,.55]}){let n=S.useMemo(()=>{let n=new c;n.setAttribute(`position`,new i(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3));let r=new u({depthTest:!1,depthWrite:!1,uniforms:{uA:{value:new a(e)},uAt:{value:new l(...t)},uTime:{value:0},uInked:d,uSize:{value:new l(1,1)}},vertexShader:`varying vec2 vUv;
void main() {
  vUv = position.xy * 0.5 + 0.5;
  gl_Position = vec4(position.xy, 1.0, 1.0);
}`,fragmentShader:`
        uniform vec3 uA;
        uniform vec2 uAt;
        uniform vec2 uSize;
        uniform float uTime;
        uniform float uInked;
        varying vec2 vUv;
        void main() {
          vec2 p = (vUv - uAt) * vec2(uSize.x / uSize.y, 1.0);
          float r = length(p);
          float a = atan(p.y, p.x) / 6.2831853 * 22.0 + uTime * 0.16;
          float w = fwidth(a) * step(fwidth(a), 0.5);
          float ray = smoothstep(0.25 - w, 0.25 + w, abs(fract(a) - 0.5));
          vec3 hi = mix(uA, vec3(1.0, 0.86, 0.56), 0.28);
          vec3 lo = uA * vec3(0.52, 0.42, 0.62);
          vec3 col = mix(lo, hi, ray);
          col = mix(col, mix(vec3(1.0, 0.95, 0.82), uA, 0.18), 1.0 - smoothstep(0.24, 0.245, r + 0.012 * sin(a * 12.566)));
          // Dots: large in the corners, gone near the middle.
          float cell = 13.0 * uSize.y / 1080.0 + 2.0;
          vec2 q = mat2(0.7071, -0.7071, 0.7071, 0.7071) * gl_FragCoord.xy / cell;
          float dotR = clamp((r - 0.42) * 0.95, 0.0, 0.62);
          float d = length(fract(q) - 0.5);
          col = mix(col, lo * 0.42, (1.0 - smoothstep(dotR - 0.07, dotR + 0.07, d)) * step(0.02, dotR));
          gl_FragColor = vec4(col, 1.0 - uInked);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`}),o=new s(n,r);return o.frustumCulled=!1,o.renderOrder=-10,o},[]),o=S.useMemo(()=>new a(e),[e]);return S.useEffect(()=>()=>{n.geometry.dispose(),n.material.dispose()},[n]),f(({gl:e},i)=>{let a=n.material.uniforms;a.uA.value.lerp(o,1-Math.exp(-i*6)),a.uAt.value.set(...t),r.getState().settings.reduceMotion||(a.uTime.value+=Math.min(i,.1)),e.getDrawingBufferSize(a.uSize.value)}),C.jsx(`primitive`,{object:n})}var T={rocket:`#ff7a2e`,diamond:`#e0142f`,bars:`#f2a81e`,gear:`#0fa39a`,piggy:`#3f74e0`,crown:`#7a3fd0`};function E(e,t,n,r=1){let i=new b(e,{frameBufferType:o}),a=new x(n,r),s=new h(t,n);return i.addPass(s),i.addPass(new m(n,a,new v({mode:g.NEUTRAL}),new _({saturation:.08}),new y)),{composer:i,aim(e){s.mainScene=e}}}function D({heavy:e=1}){let{gl:t,scene:n,camera:r,size:i,viewport:a}=p(),o=S.useMemo(()=>E(t,n,r,e),[t,n,r,e]);return S.useEffect(()=>{let e=d.value;return d.value=1,()=>{d.value=e,o.composer.dispose()}},[o]),S.useEffect(()=>o.composer.setSize(i.width,i.height),[o,i,a.dpr]),f((e,t)=>o.composer.render(t),1),null}export{w as n,T as r,D as t};