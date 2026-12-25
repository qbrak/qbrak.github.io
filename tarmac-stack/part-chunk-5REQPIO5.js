import{S as G,b as q,e as A,q as k,s as I,t as W}from"./part-chunk-ND2XWDTI.js";import{Ua as C,Wb as j,Xa as z,cb as $,gb as N,lb as D}from"./part-chunk-MLOBQC4P.js";import{a as l}from"./part-chunk-FSWEYGJD.js";var x={paint:[.27,0,1,.045,1],glass:[.05,0,1.3,.07,1],metal:[.24,.95,1.05,.04,.6],rubber:[.88,0,.45,.025,0],plain:[.72,0,.7,.035,.35],worn:[.5,0,.8,.04,.6]},m=Object.keys(x),T=l(e=>e.userData.finish??(e.metalness>.5?"metal":e.roughness>=.85?"rubber":e.roughness<=.41?"paint":"plain"),"guess"),Z=`
uniform mat3 normalMatrix;
float hash1(vec2 p) { vec3 q = fract(p.xyx * .1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
vec3 hash3(vec2 p) { vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973)); q += dot(q, q.yxz + 33.33); return fract((q.xxy + q.yzz) * q.zyx); }
float noise1(vec2 p) { vec2 i = floor(p), f = fract(p); f *= f * (3. - 2. * f); return mix(mix(hash1(i), hash1(i + vec2(1., 0.)), f.x), mix(hash1(i + vec2(0., 1.)), hash1(i + 1.), f.x), f.y); }
/** One drop per cell at most: slope in xy, 1 inside in z. Many small, few large, outlines a little uneven. \`e\` is a pixel in cells. */
vec3 drop(vec2 p, float share, float e) { p += .14 * sin(p.yx * 2.3 + 1.7) + .05 * sin(p.yx * 6.1); vec2 i = floor(p), f = fract(p) - .5; vec3 h = hash3(i); if (h.z > share) return vec3(0.); float u = fract(h.z * 37.7), r = .13 + .29 * u * u; vec2 d = (f - (h.xy - .5) * (1. - 2.2 * r)) / r; float l = length(d), in_ = 1. - smoothstep(1. - min(e / r, .9), 1., l); return vec3(d * (.22 + .78 * l * l), 1.) * in_; }
/** Water creeping down a steep side: a heavy head with a thinning tail above it. */
vec3 run(vec2 p, float e) { float c = floor(p.x / .05); vec3 h = hash3(vec2(c, 7.)); if (h.z > rain * .6) return vec3(0.); float x = p.x - (c + .3 + .4 * h.x) * .05 + .004 * sin(p.y * 23. + h.y * 6.) + .002 * sin(p.y * 61.), y = fract(p.y / 1.3 + time * (.05 + .09 * h.x) + h.y), w = .0045 * (1. - y) * smoothstep(0., .006, y) * (1. + 1.2 * exp(-y * 60.)); float d = x / max(w, .0004), in_ = (1. - smoothstep(.7, 1. + e / max(w, .0004), abs(d))) * smoothstep(.75, .3, y); return vec3(clamp(d, -1., 1.) * .8, -.7 * exp(-y * 90.), 1.) * in_; }
`,ee=l(e=>`
  float kind = ${e}; /* Windows painted into a livery are glass too. */ if (kind < .5 && max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)) < .032) kind = 1.; vec4 look_ = ${m.map((t,o)=>{let n=x[t].slice(0,4).map(f=>f.toFixed(3)).join();return o<m.length-1?`kind < ${o}.5 ? vec4(${n}) : `:`vec4(${n})`}).join("")}; faceOn = look_.w; envGain = look_.z;
  #ifndef USE_ROUGHNESSMAP
    roughnessFactor = look_.x;
  #endif
  #ifndef USE_METALNESSMAP
    metalnessFactor = look_.y;
  #endif
  // White aircraft paint gives back about four fifths of the light; more than that and it has no room left for shape.
  if (kind < .5) diffuseColor.rgb *= .8; else if (kind < 1.5) diffuseColor.rgb *= vec3(.8, 1., 1.08);
  #ifdef FINE
  // Some skins are wound inside out and drawn from both sides: take the side that is seen.
  #ifdef DOUBLE_SIDED
    float sideOf = faceDirection;
  #else
    const float sideOf = 1.;
  #endif
  { vec3 wide = max(abs(dFdx(fP)), abs(dFdy(fP))), out_ = fN * sideOf, side_ = abs(fN); float pix = max(wide.x, max(wide.y, wide.z)), spot = sqrt(length(dFdx(fP)) * length(dFdy(fP))), dry = wet * (1. - indoors(fW)), lowDust = 1. - smoothstep(.04, .55, fW.y), across = fP.y * 1.3 + fP.z;
    if (kind < .5) {
      // Skin pulled slightly between its frames bends the mirrored horizon.
      normal = normalize(normal + normalMatrix * vec3(cos(fP.x * 11.3 + sin(across * 3.1)), cos(fP.y * 9.7 + fP.x * 2.3), cos(fP.z * 10.1 - fP.x * 1.9)) * .007);
      // Air blows dirt aft: long faint streaks, most of them on the belly, and short tails behind every joint.
      float near_ = 1. - smoothstep(.012, .05, pix), belly = 1. - smoothstep(-1., -.1, out_.y), streak = mix(.5, noise1(vec2(fP.x * .45, across * 17.)), near_), c = -fP.x / .92, t = fract(c);
      float tail = smoothstep(0., .03, t) * exp(-t * 4.) * smoothstep(.55, .95, noise1(vec2(floor(c) * 17.3, across * 27.))) * near_, dirt = belly * (.10 + .16 * streak) + tail * (.10 + .22 * belly) + lowDust * (.10 + .35 * streak);
      diffuseColor.rgb *= mix(vec3(1.), vec3(.46, .43, .39), min(dirt, .6)); roughnessFactor += dirt * .35 + .03 * streak; }
    else if (kind > 1.5 && kind < 2.5) {
      // Fine turning marks and a cloudy hand polish.
      float brush = mix(.5, noise1(vec2(fP.x * 170., across * 7.)), .6 * (1. - smoothstep(.0015, .004, pix))) + (noise1(vec2(fP.x * 46., across * 5.)) - .5) * .6 * (1. - smoothstep(.005, .015, pix)), cloud = noise1(vec2(fP.x * 5., across * 7.)); roughnessFactor += (brush - .5) * .16 + (cloud - .4) * .14 + lowDust * .12; diffuseColor.rgb *= .84 + .10 * brush + .12 * cloud; }
    else if (kind > 2.5 && kind < 3.5 && diffuseColor.g < .06) {
      // A tyre, axle along z: grooves round the tread, faint rings on the wall, dust where it meets the ground.
      float tread = smoothstep(.75, .35, side_.z), near_ = 1. - smoothstep(.002, .010, pix), g = abs(fract(fP.z / .034) - .5) * 2., groove = smoothstep(.78, .92, g) * tread * near_, ring = sin(length(fP.xy) * 420.) * (1. - tread) * near_, n = noise1(fP.xy * 23. + fP.z * 31.);
      diffuseColor.rgb = mix(diffuseColor.rgb * (1. + .25 * ring), vec3(.125, .118, .108), (tread * .22 + lowDust * .16) * (.35 + n) * (1. - .75 * dry)) * (1. - .75 * groove); roughnessFactor = mix(roughnessFactor + .1 * n, .55, dry * .8); }
    else if (kind > 4.5) {
      // Chipped down to primer and bare steel, scuffed along its length, faded where the sun gets at it.
      float near_ = 1. - smoothstep(.002, .009, pix), far_ = 1. - smoothstep(.02, .07, pix), patch_ = noise1(vec2(fP.x * 2.1 + 3., across * 9.)), chip = noise1(vec2(fP.x * 31., across * 45.)) * .62 + noise1(vec2(fP.x * 83., across * 95.)) * .38, bare = smoothstep(.0, .035, chip - .895 + .13 * patch_) * near_, rim = smoothstep(-.05, .0, chip - .895 + .13 * patch_) * near_ - bare;
      float scuff = smoothstep(.62, .95, noise1(vec2(fP.x * 5., across * 150.))) * near_ * patch_, dust_ = (.10 + .22 * max(out_.y, 0.) + .35 * lowDust) * (.4 + .9 * patch_) * mix(.7, 1., far_);
      diffuseColor.rgb = mix(diffuseColor.rgb * mix(.80, 1.02, patch_), vec3(.36, .33, .29), dust_ * .42 + scuff * .28); diffuseColor.rgb = mix(diffuseColor.rgb * (1. - .35 * rim), mix(vec3(.17, .165, .16), vec3(.20, .095, .045), smoothstep(.45, .7, noise1(fP.xy * 31. + fP.z * 17.))), bare);
      roughnessFactor = mix(roughnessFactor + dust_ * .35 + scuff * .15, .42, bare * .6); metalnessFactor = bare * .35; roughnessFactor = mix(roughnessFactor, .3, dry * .5); diffuseColor.rgb *= 1. - .15 * dry; }
    else if (kind > 3.5) { roughnessFactor = mix(roughnessFactor, .5, dry * .6); diffuseColor.rgb *= 1. - .22 * dry; }
    float hold = dry * (${m.map((t,o)=>o<m.length-1?`kind < ${o}.5 ? ${x[t][4].toFixed(2)} : `:x[t][4].toFixed(2)).join("")}) * smoothstep(-.45, .0, out_.y);
    if (hold > .02) {
      vec2 q = side_.y > .5 ? fP.xz : side_.z > side_.x ? fP.xy : fP.zy; float bend = length(max(abs(dFdx(fN)), abs(dFdy(fN)))) / max(pix, 1e-5);
      // Water gathers in loose patches and along sharp edges.
      float crowd = hold * clamp(.45 + .5 * noise1(q * 5.) + .35 * smoothstep(1.5, 8., bend), 0., .97), big = 1. - smoothstep(.24, .60, spot / .026), small_ = 1. - smoothstep(.20, .50, spot / .0105); vec3 b = vec3(0.);
      if (big > 0.) { b = drop(q / .026, crowd, spot / .026) * big; if (rain > .01 && side_.y < .75) { vec3 r = run(q, spot) * big; if (r.z > .02) b = r; } if (b.z < .02 && small_ > 0.) b = drop(q / .0105 + 7.3, crowd * .75, spot / .0105) * small_ * vec3(.8, .8, .9); }
      vec3 tilt = normalMatrix * (side_.y > .5 ? vec3(b.x, 0., b.y) : side_.z > side_.x ? vec3(b.xy, 0.) : vec3(0., b.y, b.x)); bead = b.z; glint = b.z * (1. - smoothstep(.10, .32, spot / .026)); beadN = normalize(normal + tilt * 1.25);
      // A drop is a lens: dark towards the light, bright where the light comes out on the far side.
      #if NUM_DIR_LIGHTS > 0
        diffuseColor.rgb *= clamp(1. - 1.35 * dot(tilt, directionalLights[0].direction) - .10 * bead, .35, 1.7);
      #endif
      // Too far off to see them one by one, they only take the edge off the gloss.
      roughnessFactor = mix(roughnessFactor + .10 * crowd * (1. - small_), .06, bead); }
  }
  #endif
  if (bead < .001) beadN = normal;`,"SURFACE");function S(e,t,o=!1){let n=e.onBeforeCompile,f=e.customProgramCacheKey(),p=t==="keep";return e.onBeforeCompile=(d,M)=>{n.call(e,d,M),Object.assign(d.uniforms,I);let u=`varying vec3 fW, fP, fN;${o?" varying float fK;":""}`;d.vertexShader=d.vertexShader.replace("#include <common>",`#include <common>
${o?"attribute float kind; ":""}${u}`).replace("#include <begin_vertex>",`#include <begin_vertex>
      fP = position; fN = normal; { vec4 w = vec4(position, 1.);
      #ifdef USE_INSTANCING
        w = instanceMatrix * w;
      #endif
      fW = (modelMatrix * w).xyz; }${o?" fK = kind;":""}`),d.fragmentShader=d.fragmentShader.replace("#include <common>",`#include <common>
${u}
${W}${p?"":Z}`).replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
 float bead = 0., glint = 0., faceOn = .04, envGain = 1.; vec3 beadN = normal;${p?"":ee(o?"floor(fK + .5)":`${m.indexOf(t)}.`)}`).replace("#include <lights_physical_fragment>",`#include <lights_physical_fragment>${p?"":`
 material.specularColor = vec3(faceOn); material.specularColorBlended = mix(vec3(faceOn), diffuseColor.rgb, metalnessFactor);`}`).replace("#include <lights_fragment_maps>",`${p?"":"geometryNormal = beadN;"}
#include <lights_fragment_maps>
      { float in_ = indoors(fW); vec3 wN = inverseTransformDirection(normal, viewMatrix), wR = inverseTransformDirection(reflect(-geometryViewDir, beadN), viewMatrix), turn = fwidth(wR); float rough = material.roughness, up = wR.y, soft = .012 + rough * .42;
        // Below the horizon a glossy surface shows the ramp, not the sky's own lower half: pale far away, darker underfoot and in the plane's own shade. Far hills draw a thin line between the two.
        vec3 ramp = groundGlow * (.42 + .45 * exp(min(up, 0.) * 5.)) * (1. - .45 * smoothstep(.3, .95, -up) * (1. - smoothstep(.6, 4., fW.y)));
        radiance *= envGain * (1. - .30 * (1. - smoothstep(.1, .4, rough)) * exp(-pow2((up - .015) / .035))); radiance = mix(ramp * envMapIntensity * envGain, radiance, smoothstep(-soft, soft * .6, up));
        #if NUM_DIR_LIGHTS > 0
          if (glint > .01) reflectedLight.directSpecular += directLight.color * pow(saturate(dot(beadN, normalize(directLight.direction + geometryViewDir))), 300.) * glint * 1.6;
        #endif
        if (in_ > .001) { vec3 soft_ = mix(vec3(.34,.34,.325), vec3(.82,.81,.78), wN.y * .5 + .5) + doorGlow * max(wN.z, 0.) * .25; soft_ *= .80 + .20 * clamp(fW.y / 3., 0., 1.);
          // Lamps are far brighter than anything they light, so they show even in white paint.
          // On a thin tube they pass from one pixel to the next, so there they are smeared to keep them from sparkling.
          float smear = min(rough * .6 + .9 * length(turn), 1.); vec3 room = hallAt(fW, wR, smear); room += max(room - 1., 0.) * 4. * (1. - smoothstep(.10, .32, smear)) * (1. - metalnessFactor);
          irradiance = mix(irradiance, vec3(0.), in_); iblIrradiance = mix(iblIrradiance, soft_ * PI, in_); radiance = mix(radiance, room * min(envGain, 1.), in_); } }`),G(d,"fW")},e.customProgramCacheKey=()=>`${f}|light${o?"mixed":t}`,F.add(new WeakRef(e)),U(e),e}l(S,"light");var F=new Set,H=!0;function U(e){let t=e.defines??={};H!=="FINE"in t&&(H?t.FINE="":delete t.FINE,e.needsUpdate=!0)}l(U,"tune");q((e,t)=>{H=t.relief;for(let o of F){let n=o.deref();n?U(n):F.delete(o)}});var E=new WeakMap,X=l(e=>E.get(e)??e.onBeforeCompile!==N.prototype.onBeforeCompile,"hooked"),L=.05,V=l(e=>{let t=Math.max(e.r,e.g,e.b);return t>L&&e.multiplyScalar(L/t),e},"darken");function v(e){let t=e;if(!t.isMeshStandardMaterial||E.has(e))return e;E.set(e,X(e));let o=T(t);if(t.userData.finish=o,o==="keep")return S(t,o);let n=x[o];return t.roughnessMap||(t.roughness=n[0]),t.metalnessMap||(t.metalness=n[1]),o==="glass"&&!t.map&&V(t.color),S(t,o)}l(v,"finish");var B=new Map,R=new WeakMap,te=0;function oe(e,t){t&&!R.has(t)&&R.set(t,++te);let o=`${e.side}|${e.flatShading}|${t?R.get(t):0}`,n=B.get(o);return n||(n=new j({vertexColors:!0,side:e.side,flatShading:e.flatShading}),E.set(n,!1),B.set(o,S(n,"plain",!0))),n}l(oe,"jointOf");var K=l(e=>!!e.userData.moves,"moves"),re=l(e=>!!(e.map||e.normalMap||e.bumpMap||e.emissiveMap||e.roughnessMap||e.metalnessMap||e.aoMap||e.lightMap||e.alphaMap||e.displacementMap||e.envMap||e.vertexColors||e.emissive.getHex()||e.alphaTest||e.polygonOffset||e.wireframe||!e.visible||!e.depthTest||!e.depthWrite||e.isMeshPhysicalMaterial||X(e)),"special"),w=l((e,t)=>{let o=new Float32Array(e*t.length);for(let n=0;n<o.length;n++)o[n]=t[n%t.length];return new $(o,t.length)},"fill");function ce(e,t=()=>!1,o){let n=[e];for(;n.length;){let f=n.pop(),p=new Map,d=[];f.updateWorldMatrix(!0,!0);let M=f.matrixWorld.clone().invert(),u=new C,P=l(a=>{if(a!==f&&t(a))return;if(a!==f&&(K(a)||!a.visible)){n.push(a);return}for(let c of a.children)P(c);let r=a;if(!r.isMesh||r.isSkinnedMesh)return;if(r.layers.enable(k),Array.isArray(r.material)){r.material.forEach(v);return}let s=r.material,h=r.geometry;if(!s.isMeshStandardMaterial)return;let _=T(s),g=re(s),J=Object.keys(h.attributes).some(c=>!/^(position|normal|uv|color)$/.test(c))&&g;if(s.transparent||_==="keep"||r===f||J||r.isInstancedMesh||r.isBatchedMesh||Object.keys(h.morphAttributes).length||h.drawRange.count!==1/0){v(s);return}let O=`${g?s.uuid:""}|${s.side}|${s.flatShading}|${r.castShadow}|${r.renderOrder}`,y=p.get(O);y||p.set(O,y={m:s,own:g,list:[],from:[],shadow:r.castShadow,order:r.renderOrder}),u.multiplyMatrices(M,r.matrixWorld);let i=h.index&&!h.attributes.normal?h.toNonIndexed():h.clone(),b=i.attributes.position.count;i.attributes.normal||i.computeVertexNormals(),i.index||i.setIndex([...Array(b).keys()]),i.applyMatrix4(u),u.determinant()<0&&ae(i),i.clearGroups();let Y=g?s.vertexColors?/^(position|normal|uv|color)$/:/^(position|normal|uv)$/:/^(position|normal)$/;for(let c of Object.keys(i.attributes))Y.test(c)||i.deleteAttribute(c);if(g)i.attributes.uv||i.setAttribute("uv",w(b,[0,0])),s.vertexColors&&!i.attributes.color&&i.setAttribute("color",w(b,[1,1,1]));else{let c=s.color.clone();_==="glass"&&V(c),i.setAttribute("color",w(b,[c.r,c.g,c.b])),i.setAttribute("kind",w(b,[m.indexOf(_)]))}y.list.push(i),y.from.push(r)},"walk");P(f);for(let a of p.values()){a.own&&v(a.m);let r=a.own&&a.list.length===1?null:A(a.list,!1);if(a.list.forEach(h=>h.dispose()),!r){v(a.m);continue}let s=new D(r,a.own?a.m:oe(a.m,o));s.castShadow=a.shadow,s.receiveShadow=!0,s.renderOrder=a.order,s.layers.enable(k),s.name=a.own?`joined ${T(a.m)}`:"joined",d.push(...a.from),f.add(s)}let Q=l(a=>{let r=0;for(let s=a.parent;s;s=s.parent)r++;return r},"depth");for(let[a]of d.map(r=>[r,Q(r)]).sort((r,s)=>s[1]-r[1])){a.geometry.dispose();let r=a.parent;if(a.children.length){let s=new z;s.position.copy(a.position),s.quaternion.copy(a.quaternion),s.scale.copy(a.scale),s.name=a.name,s.add(...a.children),r?.add(s)}for(a.removeFromParent();r&&r!==f&&r.type==="Group"&&!r.children.length&&!K(r);){let s=r.parent;r.removeFromParent(),r=s}}}}l(ce,"dress");function ae(e){let t=e.index;for(let o=0;o<t.count;o+=3){let n=t.getX(o+1);t.setX(o+1,t.getX(o+2)),t.setX(o+2,n)}}l(ae,"turnOver");export{ce as a};
