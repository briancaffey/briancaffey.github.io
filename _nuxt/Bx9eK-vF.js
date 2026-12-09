const __vite__mapDeps=(i,m=__vite__mapDeps,d=(m.f||(m.f=["./OONBaYK-.js","./DEBZKIeY.js","./Df2QH458.js"])))=>i.map(i=>d[i]);
import{N as se}from"./D7RTkAcJ.js";import{ab as Te,ac as O,ad as he,ae as fe,af as Re,ag as J,b as B,ah as Ce,d as ee,F as de,ai as U,aj as ie,h as L,a0 as j,ak as Pe,al as Ee,C,V as P,H as Ae,r as ke,am as Be,an as Le,ao as Fe,ap as De,aq as Ie,ar as ze,a5 as _e,as as Ge,at as Ne,au as Ue,S as ae,$ as Oe,G as V,P as We,a3 as Ve,a4 as je,a7 as He,g as oe,av as qe,L as Qe,R as pe,aw as Ye,ax as ge,U as $e,x as W,e as Xe,D as Ke,ay as Je,s as re,M as ve,n as be,T as Ze,z as et,az as tt,K as it,_ as st,aA as at,aB as ot}from"./DEBZKIeY.js";import{D as rt,Q as q,E as we,G as ne,M as K,O as X,L as nt,S as lt,l as ht}from"./DRF8only.js";class ct extends Te{constructor(e){super(e),this.type=O}parse(e){const o=function(l,p){switch(l){case 1:throw new Error("THREE.HDRLoader: Read Error: "+(p||""));case 2:throw new Error("THREE.HDRLoader: Write Error: "+(p||""));case 3:throw new Error("THREE.HDRLoader: Bad File Format: "+(p||""));default:case 4:throw new Error("THREE.HDRLoader: Memory Error: "+(p||""))}},d=function(l,p,v){p=p||1024;let _=l.pos,S=-1,u=0,m="",w=String.fromCharCode.apply(null,new Uint16Array(l.subarray(_,_+128)));for(;0>(S=w.indexOf(`
`))&&u<p&&_<l.byteLength;)m+=w,u+=w.length,_+=128,w=String.fromCharCode.apply(null,new Uint16Array(l.subarray(_,_+128)));return-1<S?(l.pos+=u+S+1,m+w.slice(0,S)):!1},y=function(l){const p=/^#\?(\S+)/,v=/^\s*GAMMA\s*=\s*(\d+(\.\d+)?)\s*$/,M=/^\s*EXPOSURE\s*=\s*(\d+(\.\d+)?)\s*$/,_=/^\s*FORMAT=(\S+)\s*$/,S=/^\s*\-Y\s+(\d+)\s+\+X\s+(\d+)\s*$/,u={valid:0,string:"",comments:"",programtype:"RGBE",format:"",gamma:1,exposure:1,width:0,height:0};let m,w;for((l.pos>=l.byteLength||!(m=d(l)))&&o(1,"no header found"),(w=m.match(p))||o(3,"bad initial token"),u.valid|=1,u.programtype=w[1],u.string+=m+`
`;m=d(l),m!==!1;){if(u.string+=m+`
`,m.charAt(0)==="#"){u.comments+=m+`
`;continue}if((w=m.match(v))&&(u.gamma=parseFloat(w[1])),(w=m.match(M))&&(u.exposure=parseFloat(w[1])),(w=m.match(_))&&(u.valid|=2,u.format=w[1]),(w=m.match(S))&&(u.valid|=4,u.height=parseInt(w[1],10),u.width=parseInt(w[2],10)),u.valid&2&&u.valid&4)break}return u.valid&2||o(3,"missing format specifier"),u.valid&4||o(3,"missing image size specifier"),u},E=function(l,p,v){const M=p;if(M<8||M>32767||l[0]!==2||l[1]!==2||l[2]&128)return new Uint8Array(l);M!==(l[2]<<8|l[3])&&o(3,"wrong scanline width");const _=new Uint8Array(4*p*v);_.length||o(4,"unable to allocate buffer space");let S=0,u=0;const m=4*M,w=new Uint8Array(4),H=new Uint8Array(m);let ue=v;for(;ue>0&&u<l.byteLength;){u+4>l.byteLength&&o(1),w[0]=l[u++],w[1]=l[u++],w[2]=l[u++],w[3]=l[u++],(w[0]!=2||w[1]!=2||(w[2]<<8|w[3])!=M)&&o(3,"bad rgbe scanline format");let $=0,z;for(;$<m&&u<l.byteLength;){z=l[u++];const G=z>128;if(G&&(z-=128),(z===0||$+z>m)&&o(3,"bad scanline data"),G){const N=l[u++];for(let me=0;me<z;me++)H[$++]=N}else H.set(l.subarray(u,u+z),$),$+=z,u+=z}const Se=M;for(let G=0;G<Se;G++){let N=0;_[S]=H[G+N],N+=M,_[S+1]=H[G+N],N+=M,_[S+2]=H[G+N],N+=M,_[S+3]=H[G+N],S+=4}ue--}return _},A=function(l,p,v,M){const _=l[p+3],S=Math.pow(2,_-128)/255;v[M+0]=l[p+0]*S,v[M+1]=l[p+1]*S,v[M+2]=l[p+2]*S,v[M+3]=1},T=function(l,p,v,M){const _=l[p+3],S=Math.pow(2,_-128)/255;v[M+0]=J.toHalfFloat(Math.min(l[p+0]*S,65504)),v[M+1]=J.toHalfFloat(Math.min(l[p+1]*S,65504)),v[M+2]=J.toHalfFloat(Math.min(l[p+2]*S,65504)),v[M+3]=J.toHalfFloat(1)},c=new Uint8Array(e);c.pos=0;const R=y(c),k=R.width,x=R.height,b=E(c.subarray(c.pos),k,x);let f,I,F;switch(this.type){case he:F=b.length/4;const l=new Float32Array(F*4);for(let v=0;v<F;v++)A(b,v*4,l,v*4);f=l,I=he;break;case O:F=b.length/4;const p=new Uint16Array(F*4);for(let v=0;v<F;v++)T(b,v*4,p,v*4);f=p,I=O;break;default:throw new Error("THREE.HDRLoader: Unsupported type: "+this.type)}return{width:k,height:x,data:f,header:R.string,gamma:R.gamma,exposure:R.exposure,type:I,colorSpace:Re,minFilter:fe,magFilter:fe,generateMipmaps:!1,flipY:!0}}setDataType(e){return this.type=e,this}}const te={name:"CopyShader",uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`};class Y{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error("THREE.Pass: .render() must be implemented in derived pass.")}dispose(){}}const ut=new Ce(-1,1,1,-1,0,1);class mt extends ee{constructor(){super(),this.setAttribute("position",new de([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute("uv",new de([0,2,0,0,2,0],2))}}const ft=new mt;class ce{constructor(e){this._mesh=new B(ft,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,ut)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}}class dt extends Y{constructor(e,t="tDiffuse"){super(),this.textureID=t,this.uniforms=null,this.material=null,e instanceof U?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=ie.clone(e.uniforms),this.material=new U({name:e.name!==void 0?e.name:"unspecified",defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this._fsQuad=new ce(this.material)}render(e,t,i){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=i.texture),this._fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}}class xe extends Y{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,i){const a=e.getContext(),s=e.state;s.buffers.color.setMask(!1),s.buffers.depth.setMask(!1),s.buffers.color.setLocked(!0),s.buffers.depth.setLocked(!0);let o,r;this.inverse?(o=0,r=1):(o=1,r=0),s.buffers.stencil.setTest(!0),s.buffers.stencil.setOp(a.REPLACE,a.REPLACE,a.REPLACE),s.buffers.stencil.setFunc(a.ALWAYS,o,4294967295),s.buffers.stencil.setClear(r),s.buffers.stencil.setLocked(!0),e.setRenderTarget(i),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),s.buffers.color.setLocked(!1),s.buffers.depth.setLocked(!1),s.buffers.color.setMask(!0),s.buffers.depth.setMask(!0),s.buffers.stencil.setLocked(!1),s.buffers.stencil.setFunc(a.EQUAL,1,4294967295),s.buffers.stencil.setOp(a.KEEP,a.KEEP,a.KEEP),s.buffers.stencil.setLocked(!0)}}class pt extends Y{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}}class gt{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){const i=e.getSize(new L);this._width=i.width,this._height=i.height,t=new j(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:O}),t.texture.name="EffectComposer.rt1"}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name="EffectComposer.rt2",this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new dt(te),this.copyPass.material.blending=Pe,this.timer=new Ee}swapBuffers(){const e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){const t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){this.timer.update(),e===void 0&&(e=this.timer.getDelta());const t=this.renderer.getRenderTarget();let i=!1;for(let a=0,s=this.passes.length;a<s;a++){const o=this.passes[a];if(o.enabled!==!1){if(o.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(a),o.render(this.renderer,this.writeBuffer,this.readBuffer,e,i),o.needsSwap){if(i){const r=this.renderer.getContext(),n=this.renderer.state.buffers.stencil;n.setFunc(r.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),n.setFunc(r.EQUAL,1,4294967295)}this.swapBuffers()}xe!==void 0&&(o instanceof xe?i=!0:o instanceof pt&&(i=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){const t=this.renderer.getSize(new L);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;const i=this._width*this._pixelRatio,a=this._height*this._pixelRatio;this.renderTarget1.setSize(i,a),this.renderTarget2.setSize(i,a);for(let s=0;s<this.passes.length;s++)this.passes[s].setSize(i,a)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}}class vt extends Y{constructor(e,t,i=null,a=null,s=null){super(),this.scene=e,this.camera=t,this.overrideMaterial=i,this.clearColor=a,this.clearAlpha=s,this.clear=!0,this.clearDepth=!1,this.needsSwap=!1,this.isRenderPass=!0,this._oldClearColor=new C}render(e,t,i){const a=e.autoClear;e.autoClear=!1;let s,o;this.overrideMaterial!==null&&(o=this.scene.overrideMaterial,this.scene.overrideMaterial=this.overrideMaterial),this.clearColor!==null&&(e.getClearColor(this._oldClearColor),e.setClearColor(this.clearColor,e.getClearAlpha())),this.clearAlpha!==null&&(s=e.getClearAlpha(),e.setClearAlpha(this.clearAlpha)),this.clearDepth==!0&&e.clearDepth(),e.setRenderTarget(this.renderToScreen?null:i),this.clear===!0&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),e.render(this.scene,this.camera),this.clearColor!==null&&e.setClearColor(this._oldClearColor),this.clearAlpha!==null&&e.setClearAlpha(s),this.overrideMaterial!==null&&(this.scene.overrideMaterial=o),e.autoClear=a}}const bt={uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new C(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`};class Q extends Y{constructor(e,t=1,i,a){super(),this.strength=t,this.radius=i,this.threshold=a,this.resolution=e!==void 0?new L(e.x,e.y):new L(256,256),this.clearColor=new C(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let s=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);this.renderTargetBright=new j(s,o,{type:O,depthBuffer:!1}),this.renderTargetBright.texture.name="UnrealBloomPass.bright",this.renderTargetBright.texture.generateMipmaps=!1;for(let g=0;g<this.nMips;g++){const d=new j(s,o,{type:O,depthBuffer:!1});d.texture.name="UnrealBloomPass.h"+g,d.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(d);const y=new j(s,o,{type:O,depthBuffer:!1});y.texture.name="UnrealBloomPass.v"+g,y.texture.generateMipmaps=!1,this.renderTargetsVertical.push(y),s=Math.round(s/2),o=Math.round(o/2)}const r=bt;this.highPassUniforms=ie.clone(r.uniforms),this.highPassUniforms.luminosityThreshold.value=a,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new U({uniforms:this.highPassUniforms,vertexShader:r.vertexShader,fragmentShader:r.fragmentShader}),this.separableBlurMaterials=[];const n=[6,10,14,18,22];s=Math.round(this.resolution.x/2),o=Math.round(this.resolution.y/2);for(let g=0;g<this.nMips;g++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(n[g])),this.separableBlurMaterials[g].uniforms.invSize.value=new L(1/s,1/o),s=Math.round(s/2),o=Math.round(o/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;const h=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=h,this.bloomTintColors=[new P(1,1,1),new P(1,1,1),new P(1,1,1),new P(1,1,1),new P(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=ie.clone(te.uniforms),this.blendMaterial=new U({uniforms:this.copyUniforms,vertexShader:te.vertexShader,fragmentShader:te.fragmentShader,premultipliedAlpha:!0,blending:Ae,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new C,this._oldClearAlpha=1,this._basic=new ke,this._fsQuad=new ce(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(e,t){let i=Math.round(e/2),a=Math.round(t/2);this.renderTargetBright.setSize(i,a);for(let s=0;s<this.nMips;s++)this.renderTargetsHorizontal[s].setSize(i,a),this.renderTargetsVertical[s].setSize(i,a),this.separableBlurMaterials[s].uniforms.invSize.value=new L(1/i,1/a),i=Math.round(i/2),a=Math.round(a/2)}render(e,t,i,a,s){e.getClearColor(this._oldClearColor),this._oldClearAlpha=e.getClearAlpha();const o=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0),s&&e.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this._fsQuad.material=this._basic,this._basic.map=i.texture,e.setRenderTarget(null),e.clear(),this._fsQuad.render(e)),this.highPassUniforms.tDiffuse.value=i.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,e.setRenderTarget(this.renderTargetBright),e.clear(),this._fsQuad.render(e);let r=this.renderTargetBright;for(let n=0;n<this.nMips;n++)this._fsQuad.material=this.separableBlurMaterials[n],this.separableBlurMaterials[n].uniforms.colorTexture.value=r.texture,this.separableBlurMaterials[n].uniforms.direction.value=Q.BlurDirectionX,e.setRenderTarget(this.renderTargetsHorizontal[n]),e.clear(),this._fsQuad.render(e),this.separableBlurMaterials[n].uniforms.colorTexture.value=this.renderTargetsHorizontal[n].texture,this.separableBlurMaterials[n].uniforms.direction.value=Q.BlurDirectionY,e.setRenderTarget(this.renderTargetsVertical[n]),e.clear(),this._fsQuad.render(e),r=this.renderTargetsVertical[n];this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,e.setRenderTarget(this.renderTargetsHorizontal[0]),e.clear(),this._fsQuad.render(e),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,s&&e.state.buffers.stencil.setTest(!0),this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(i),this._fsQuad.render(e)),e.setClearColor(this._oldClearColor,this._oldClearAlpha),e.autoClear=o}_getSeparableBlurMaterial(e){const t=[],i=e/3;for(let o=0;o<e;o++)t.push(.39894*Math.exp(-.5*o*o/(i*i))/i);const a=[],s=[];for(let o=1;o<e;o+=2){const r=t[o],n=o+1<e?t[o+1]:0,h=r+n;a.push((o*r+(o+1)*n)/h),s.push(h)}return new U({defines:{KERNEL_PAIRS:a.length},uniforms:{colorTexture:{value:null},invSize:{value:new L(.5,.5)},direction:{value:new L(.5,.5)},centerWeight:{value:t[0]},gaussianOffsets:{value:a},gaussianWeights:{value:s}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float centerWeight;
				uniform float gaussianOffsets[KERNEL_PAIRS];
				uniform float gaussianWeights[KERNEL_PAIRS];

				void main() {

					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * centerWeight;

					for ( int i = 0; i < KERNEL_PAIRS; i ++ ) {

						vec2 uvOffset = direction * invSize * gaussianOffsets[ i ];
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * gaussianWeights[ i ];

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}`})}_getCompositeMaterial(e){return new U({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}`})}}Q.BlurDirectionX=new L(1,0);Q.BlurDirectionY=new L(0,1);const Z={name:"OutputShader",uniforms:{tDiffuse:{value:null},toneMappingExposure:{value:1}},vertexShader:`
		precision highp float;

		uniform mat4 modelViewMatrix;
		uniform mat4 projectionMatrix;

		attribute vec3 position;
		attribute vec2 uv;

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		precision highp float;

		uniform sampler2D tDiffuse;

		#include <tonemapping_pars_fragment>
		#include <colorspace_pars_fragment>

		varying vec2 vUv;

		void main() {

			gl_FragColor = texture2D( tDiffuse, vUv );

			// tone mapping

			#ifdef LINEAR_TONE_MAPPING

				gl_FragColor.rgb = LinearToneMapping( gl_FragColor.rgb );

			#elif defined( REINHARD_TONE_MAPPING )

				gl_FragColor.rgb = ReinhardToneMapping( gl_FragColor.rgb );

			#elif defined( CINEON_TONE_MAPPING )

				gl_FragColor.rgb = CineonToneMapping( gl_FragColor.rgb );

			#elif defined( ACES_FILMIC_TONE_MAPPING )

				gl_FragColor.rgb = ACESFilmicToneMapping( gl_FragColor.rgb );

			#elif defined( AGX_TONE_MAPPING )

				gl_FragColor.rgb = AgXToneMapping( gl_FragColor.rgb );

			#elif defined( NEUTRAL_TONE_MAPPING )

				gl_FragColor.rgb = NeutralToneMapping( gl_FragColor.rgb );

			#elif defined( CUSTOM_TONE_MAPPING )

				gl_FragColor.rgb = CustomToneMapping( gl_FragColor.rgb );

			#endif

			// color space

			#ifdef SRGB_TRANSFER

				gl_FragColor = sRGBTransferOETF( gl_FragColor );

			#endif

		}`};class wt extends Y{constructor(){super(),this.isOutputPass=!0,this.uniforms=ie.clone(Z.uniforms),this.material=new Be({name:Z.name,uniforms:this.uniforms,vertexShader:Z.vertexShader,fragmentShader:Z.fragmentShader}),this._fsQuad=new ce(this.material),this._outputColorSpace=null,this._toneMapping=null}render(e,t,i){this.uniforms.tDiffuse.value=i.texture,this.uniforms.toneMappingExposure.value=e.toneMappingExposure,(this._outputColorSpace!==e.outputColorSpace||this._toneMapping!==e.toneMapping)&&(this._outputColorSpace=e.outputColorSpace,this._toneMapping=e.toneMapping,this.material.defines={},Le.getTransfer(this._outputColorSpace)===Fe&&(this.material.defines.SRGB_TRANSFER=""),this._toneMapping===De?this.material.defines.LINEAR_TONE_MAPPING="":this._toneMapping===Ie?this.material.defines.REINHARD_TONE_MAPPING="":this._toneMapping===ze?this.material.defines.CINEON_TONE_MAPPING="":this._toneMapping===_e?this.material.defines.ACES_FILMIC_TONE_MAPPING="":this._toneMapping===Ge?this.material.defines.AGX_TONE_MAPPING="":this._toneMapping===Ne?this.material.defines.NEUTRAL_TONE_MAPPING="":this._toneMapping===Ue&&(this.material.defines.CUSTOM_TONE_MAPPING=""),this.material.needsUpdate=!0),this.renderToScreen===!0?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}}const le=1.1,Me=`
precision highp float;
precision highp int;
precision highp sampler2D;
attribute vec2 ref;
uniform sampler2D tStones;
uniform int uWidth;
uniform int uRows;
uniform int uMotion;
uniform float uTime;
uniform float uAssemble;
uniform float uScale;
flat varying ivec2 vAt;
flat varying float vPlane;
flat varying vec3 vNrm;
flat varying vec3 vShift;
varying vec3 vPos;

void main () {
  int gem = int(ref.x + 0.5);
  vAt = ivec2((gem / uRows) * uWidth, gem % uRows);
  vPlane = ref.y;
  vNrm = texelFetch(tStones, vAt + ivec2(${K} + int(ref.y + 0.5), 0), 0).xyz;
  vPos = position;

  // Stones can move, but only by sliding: every corner of a stone gets the same shift, so
  // the planes the fragment shader traces stay valid.
  vec3 shift = vec3(0.0);
  if (uMotion > 0) {
    vec4 c = texelFetch(tStones, vAt + ivec2(2, 0), 0);
    float rnd = texelFetch(tStones, vAt + ivec2(4, 0), 0).w;
    vec3 up = -texelFetch(tStones, vAt + ivec2(${K}, 0), 0).xyz;
    if (uMotion == 1) {
      shift = up * uScale * 0.9 * (0.5 + 0.5 * sin(uTime * 1.3 + rnd * 6.2832));
    } else if (uMotion == 2) {
      float w = sin(c.y * 5.0 - uTime * 2.2 + c.x * 1.5);
      shift = up * uScale * 2.6 * pow(max(w, 0.0), 6.0);
    } else {
      // Assemble: stones arrive from outside, lowest first.
      float start = (c.y * 0.5 + 0.5) * 0.7 + rnd * 0.12;
      float t = clamp((uAssemble - start) / 0.18, 0.0, 1.0);
      float ease = 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t);
      shift = (up * 1.6 + vec3(0.0, 0.5, 0.0)) * (1.0 - ease) + up * uScale * 1.2 * sin(ease * 3.1416) * 0.4;
      if (t <= 0.0) { shift = up * 1e4; }
    }
  }
  vShift = shift;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position + shift, 1.0);
}
`,ye=`
precision highp float;
precision highp int;
precision highp sampler2D;

uniform sampler2D tStones;
uniform sampler2D tEnv;
uniform sampler2D tBack;
uniform mat4 uMVP;
uniform mat3 uLocalToWorld;
uniform vec3 uCamLocal;
uniform float uBackPass;
uniform int uBounces;
uniform float uRefraction;
uniform float uFire;
uniform float uSaturation;
uniform float uScale;
uniform float uSparkle;
uniform vec2 uLampEdge;
uniform vec3 uLightDir[3];
uniform vec3 uLightColor[3];
uniform vec3 uBaseReflect;
uniform vec3 uBaseDiffuse;
uniform vec3 uBaseTransmit;
uniform vec3 uBaseEmit;
uniform float uBaseIor;
uniform float uRoomGain;
uniform float uRoomCap;

flat varying ivec2 vAt;
flat varying float vPlane;
flat varying vec3 vNrm;
flat varying vec3 vShift;
varying vec3 vPos;

// The room: the HDR photograph plus three small, very bright lamps. The lamps are what
// make the stones flash as they turn.
vec3 room (vec3 dl, float lod) {
  vec3 d = normalize(uLocalToWorld * dl);
  vec2 uv = vec2(atan(d.z, d.x) * 0.15915494 + 0.5, asin(clamp(d.y, -1.0, 1.0)) * 0.31830989 + 0.5);
  // Windows in the photograph are far brighter than anything else in it. Left alone they
  // wash whole patches of stones out to white, so the room is capped and the lamps do the flashing.
  vec3 c = min(textureLod(tEnv, uv, lod).rgb, vec3(uRoomCap)) * uRoomGain;
  if (lod < 3.0) {
    for (int i = 0; i < 3; i++) {
      c += uLightColor[i] * uSparkle * smoothstep(uLampEdge.x, uLampEdge.y, dot(d, uLightDir[i]));
    }
  }
  return c;
}

float schlick (float cosTheta, float n1, float n2) {
  float r0 = (n1 - n2) / (n1 + n2);
  r0 *= r0;
  float x = 1.0 - clamp(cosTheta, 0.0, 1.0);
  return r0 + (1.0 - r0) * x * x * x * x * x;
}

// Leave the stone through a facet. Red, green and blue bend by slightly different
// amounts, which is where a diamond's coloured flashes come from.
vec3 leave (vec3 dir, vec3 n, float ior, float spread) {
  vec3 r = refract(dir, -n, ior - spread);
  vec3 g = refract(dir, -n, ior);
  vec3 b = refract(dir, -n, ior + spread);
  vec3 c = vec3(0.0);
  if (dot(g, g) > 0.0) { c.g = room(g, 0.0).g; }
  if (dot(r, r) > 0.0) { c.r = room(r, 0.0).r; } else { c.r = c.g; }
  if (dot(b, b) > 0.0) { c.b = room(b, 0.0).b; } else { c.b = c.g; }
  return c;
}

float hash13 (vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

// Smooth noise: random values on a grid, blended.
float vnoise (vec3 p) {
  vec3 i = floor(p);
  vec3 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(mix(hash13(i), hash13(i + vec3(1, 0, 0)), f.x), mix(hash13(i + vec3(0, 1, 0)), hash13(i + vec3(1, 1, 0)), f.x), f.y),
    mix(mix(hash13(i + vec3(0, 0, 1)), hash13(i + vec3(1, 0, 1)), f.x), mix(hash13(i + vec3(0, 1, 1)), hash13(i + vec3(1, 1, 1)), f.x), f.y),
    f.z);
}

void main () {
  if (uBackPass > 0.5 && dot(vPos, normalize(uCamLocal)) > 0.0) { discard; }

  vec4 info = texelFetch(tStones, vAt, 0);
  vec4 more = texelFetch(tStones, vAt + ivec2(1, 0), 0);
  vec4 where = texelFetch(tStones, vAt + ivec2(2, 0), 0);
  int flags = int(where.w + 0.5);
  float whiteFoil = float((flags / 2) % 2);
  bool hasBase = (flags / 4) % 2 == 0;
  vec3 tint = max(info.rgb, vec3(0.012));
  float ior = 1.0 + (info.a - 1.0) * uRefraction;
  float spread = more.x * uFire;
  int count = int(more.y + 0.5);
  float milk = more.z;
  float play = more.w;
  vec3 absorb = -log(tint) * uSaturation / (uScale * 2.4);

  vec3 cam = uCamLocal - vShift;
  vec3 n = normalize(vNrm);
  vec3 rd = normalize(vPos - cam);
  if (flags % 2 == 1 && vPlane > 0.5) {
    // A polished dome: shade it as the ellipsoid its facets approximate.
    vec4 qa = texelFetch(tStones, vAt + ivec2(3, 0), 0);
    vec4 qb = texelFetch(tStones, vAt + ivec2(4, 0), 0);
    vec3 d = vPos - where.xyz;
    vec3 sm = vec3(qa.x * d.x + qa.w * d.y + qb.x * d.z, qa.w * d.x + qa.y * d.y + qb.y * d.z, qb.x * d.x + qb.y * d.y + qa.z * d.z);
    sm = normalize(sm);
    if (dot(sm, n) > 0.2) { n = sm; }
  }
  if (dot(rd, n) > 0.0) { n = -n; }

  vec3 baseReflect = mix(uBaseReflect, vec3(max(uBaseReflect.r, max(uBaseReflect.g, uBaseReflect.b))) * 1.08, whiteFoil);
  vec3 baseDiffuse = mix(uBaseDiffuse, vec3(max(uBaseDiffuse.r, max(uBaseDiffuse.g, uBaseDiffuse.b))), whiteFoil);

  float fresnel = schlick(dot(-rd, n), 1.0, ior);
  vec3 mirror = room(reflect(rd, n), 0.0);

  vec3 p = vPos;
  vec3 dir = refract(rd, n, 1.0 / ior);
  vec3 through = vec3(1.0);
  vec3 col = vec3(0.0);

  if (milk < 0.98) {
    for (int bounce = 0; bounce < uBounces; bounce++) {
      // Find the facet this ray leaves through: the nearest plane ahead of it.
      float tMin = 1e9;
      int hit = -1;
      vec3 hn = vec3(0.0);
      for (int k = 0; k < count; k++) {
        vec4 pl = texelFetch(tStones, vAt + ivec2(${K} + k, 0), 0);
        float dn = dot(pl.xyz, dir);
        if (dn > 1e-6) {
          float t = (pl.w - dot(pl.xyz, p)) / dn;
          if (t < tMin) { tMin = t; hit = k; hn = pl.xyz; }
        }
      }
      if (hit < 0) { break; }
      float t = max(tMin, 0.0);
      p += dir * t;
      through *= exp(-absorb * t);

      if (hit == 0 && hasBase) {
        // The flat base, resting on whatever the stones are set in.
        col += through * uBaseEmit;
        if (uBaseTransmit.g > 0.0) {
          vec3 o = refract(dir, -hn, ior / uBaseIor);
          if (dot(o, o) > 0.0) {
            float fr = schlick(dot(dir, hn), ior, uBaseIor);
            vec3 seen = room(o, 0.0);
            if (uBackPass < 0.5) {
              // Follow the ray across the inside of the globe and look up what the far
              // wall of stones looks like there.
              vec3 q = p + o * max(-2.0 * dot(p, o), 0.0);
              vec4 clip = uMVP * vec4(q, 1.0);
              vec4 back = texture(tBack, clip.xy / clip.w * 0.5 + 0.5);
              seen = mix(seen, back.rgb, back.a);
            }
            col += through * (1.0 - fr) * uBaseTransmit * seen;
            through *= fr;
          }
        } else {
          vec3 up = -hn;
          vec3 light = room(up, 6.0);
          for (int i = 0; i < 3; i++) {
            light += uLightColor[i] * 0.02 * max(dot(normalize(uLocalToWorld * up), uLightDir[i]), 0.0);
          }
          // That light also crossed the stone on its way in.
          col += through * baseDiffuse * light * pow(tint, vec3(0.5 * uSaturation));
          through *= baseReflect;
        }
        dir = reflect(dir, hn);
      } else {
        vec3 o = refract(dir, -hn, ior);
        if (dot(o, o) > 0.0) {
          float fr = schlick(dot(dir, hn), ior, 1.0);
          col += through * (1.0 - fr) * leave(dir, hn, ior, spread);
          through *= fr;
        }
        // Otherwise the angle is too shallow to escape: total internal reflection.
        dir = reflect(dir, hn);
      }
      if (max(through.r, max(through.g, through.b)) < 0.012) { break; }
    }
    // Whatever is still bouncing around gets a soft, averaged view of the room.
    col += through * room(dir, 3.5) * 0.6;
  }

  if (milk > 0.0 || play > 0.0) {
    // Stones that scatter light inside are lit like a surface, with some of the traced
    // result left in according to how clear they are.
    vec3 nw = normalize(uLocalToWorld * n);
    vec3 light = room(n, 5.5) * 1.3;
    for (int i = 0; i < 3; i++) {
      light += uLightColor[i] * 0.028 * max(dot(nw, uLightDir[i]) * 0.75 + 0.25, 0.0);
    }
    vec3 body = tint * light;
    if (play > 0.0) {
      // Play of colour: soft-edged patches, each flashing one spectral colour that shifts
      // as the view changes. The patches come from smooth noise through the stone.
      float rnd = texelFetch(tStones, vAt + ivec2(4, 0), 0).w;
      vec3 q = mat3(0.8, 0.5, -0.33, -0.6, 0.72, -0.35, 0.06, 0.48, 0.87) * (vPos / uScale * 2.4) + rnd * 37.0;
      float ang = dot(reflect(rd, n), normalize(vec3(0.3, 0.8, 0.5)));
      float hue = 0.45 + vnoise(q * 3.4) * 1.3 + vnoise(q * 8.0) * 0.4 + ang * 0.9;
      float spot = smoothstep(0.54, 0.66, vnoise(q * 5.2 + 11.0) + 0.2 * sin(ang * 5.0 + hue * 4.0));
      vec3 flash = (0.5 + 0.5 * cos(6.28318 * (hue + vec3(0.0, 0.33, 0.67)))) * spot;
      body += flash * play * light * 0.85;
    }
    col = mix(col, body, max(milk, play * 0.6));
  }

  gl_FragColor = vec4(mix(col, mirror, fresnel), 1.0);
}
`,xt=`
precision highp float;
precision highp int;
precision highp sampler2D;
attribute vec2 ref;
uniform sampler2D tStones;
uniform int uWidth;
uniform int uRows;
varying vec3 vTint;
flat varying vec3 vNrm;
void main () {
  int gem = int(ref.x + 0.5);
  ivec2 at = ivec2((gem / uRows) * uWidth, gem % uRows);
  vTint = texelFetch(tStones, at, 0).rgb;
  vNrm = texelFetch(tStones, at + ivec2(${K} + int(ref.y + 0.5), 0), 0).xyz;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,Mt=`
uniform float uStrength;
varying vec3 vTint;
flat varying vec3 vNrm;
void main () {
  float h = fract(sin(dot(vNrm, vec3(127.1, 311.7, 74.7))) * 43758.5453);
  float focus = 0.6 + 3.2 * pow(h, 4.0);
  gl_FragColor = vec4(mix(vec3(1.0), pow(vTint, vec3(0.18)) * focus, uStrength), 1.0);
}
`;class Tt{params;subject;measured={fps:0,pixelRatio:1,worstMs:0,stones:0,triangles:0,buildMs:0};container;events;models;renderer;scene=new ae;backScene=new ae;causticScene=new ae;camera=new Oe(34,1,.1,100);controls;composer;bloom;tilt=new V;globe=new V;backGlobe=new V;causticGlobe=new V;gemMesh=null;backMesh=null;causticMesh=null;orb=null;orbMaterial;lamp=new We(16757850,0,0,2);table=new V;stand=new V;keyLight;fillLight;shared={};tracedMaterial;backMaterial;causticMaterial;backTarget;causticTarget;stoneTexture=null;envCache=new Map;worker=null;job=0;waiting=null;packed=null;loadedModel="";bodyRest=null;lift=0;frame=0;running=!1;last=0;time=0;assemble=1;pixelRatio=1;maxPixelRatio=2;fpsFrames=0;fpsTime=0;worst=0;slowStreak=0;observer=null;disposed=!1;black=new C(0,0,0);flight=null;maxRows=4096;constructor(e,t,i={},a={}){this.container=e,this.subject=t.subject,this.models=t.models||{},this.params={...rt,...i},this.events=a}get canvas(){return this.renderer.domElement}async init(){const e=q[this.params.quality]||q.medium;this.maxPixelRatio=Math.min(window.devicePixelRatio||1,e.pixelRatio),this.pixelRatio=this.maxPixelRatio;const t=new Ve({antialias:!1,powerPreference:"high-performance",preserveDrawingBuffer:!1});this.renderer=t,t.setPixelRatio(this.pixelRatio),t.toneMapping=_e,t.shadowMap.enabled=!0,t.shadowMap.type=je,t.domElement.style.display="block",t.domElement.style.width="100%",t.domElement.style.height="100%",this.container.appendChild(t.domElement),this.maxRows=Math.min(4096,t.capabilities.maxTextureSize);const i=this.subject==="figure",a=this.subject==="stone";this.camera.position.set(4.3,2.2,4.2),a&&this.camera.position.set(2.2,2.3,2.9),i&&this.camera.position.set(1.5,1.4,3.5),this.controls=new He(this.camera,t.domElement),this.controls.target.set(0,a?.35:i?.8:le-.12,0),this.controls.enableDamping=!0,this.controls.dampingFactor=.06,this.controls.enablePan=!1,this.controls.minDistance=a?1.5:1.35,this.controls.maxDistance=11,this.controls.maxPolarAngle=Math.PI*.497,this.setImmersive(!1),this.backTarget=new j(4,4,{type:O,depthBuffer:!0}),this.causticTarget=new j(768,768,{depthBuffer:!1}),this.causticTarget.texture.colorSpace=oe,this.buildMaterials(),this.buildRoom();const s=new j(4,4,{type:O,samples:4});this.composer=new gt(t,s),this.composer.addPass(new vt(this.scene,this.camera)),this.bloom=new Q(new L(256,256),.4,.2,3),this.composer.addPass(this.bloom),this.composer.addPass(new wt),this.worker=new Worker(new URL(""+new URL("worker-DTmJneI6.js",import.meta.url).href,import.meta.url),{type:"module"}),this.worker.onmessage=r=>this.onReply(r.data),this.worker.onerror=()=>{this.events.onProgress?.("The stone setter could not start",1),this.waiting?.(),this.waiting=null},this.events.onProgress?.("Loading the room",0);const o=[this.loadEnvironment(this.params.environment),this.loadWood()];this.subject==="globe"&&o.push(this.loadEarth()),i&&o.push(this.loadModel(this.params.model)),await Promise.all(o),!this.disposed&&(this.applyParams(),this.observer=new ResizeObserver(()=>this.resize()),this.observer.observe(this.container),this.resize(),await this.rebuild())}async loadEnvironment(e){const t=we[e]||we.lounge;let i=this.envCache.get(t.file);i||(i=await new ct().loadAsync(`${ne}/${t.file}`),i.mapping=qe,i.generateMipmaps=!0,i.minFilter=Qe,i.wrapS=pe,i.needsUpdate=!0,this.envCache.set(t.file,i)),!this.disposed&&(this.scene.background=i,this.scene.environment=i,this.backScene.environment=i,this.shared.tEnv.value=i)}async loadEarth(){try{const e=async a=>{const s=new Image;s.src=`${ne}/${a}`,await s.decode();const o=document.createElement("canvas");o.width=s.naturalWidth,o.height=s.naturalHeight;const r=o.getContext("2d",{willReadFrequently:!0});return r.drawImage(s,0,0),r.getImageData(0,0,o.width,o.height)},[t,i]=await Promise.all([e("earth-relief.webp"),e("earth-color.jpg")]);this.post({id:0,kind:"earth-data",data:{relief:t.data,rw:t.width,rh:t.height,color:i.data,cw:i.width,ch:i.height}})}catch{}}async loadWood(){const e=new Ye,t=async(i,a)=>{const s=await e.loadAsync(`${ne}/wood/wood_table_001_${i}_1k.jpg`);return s.wrapS=s.wrapT=pe,s.repeat.set(2,2),s.anisotropy=8,a&&(s.colorSpace=oe),s};try{const[i,a]=await Promise.all([t("diff",!0),t("nor_gl",!1)]),s=this.table.children[0].material;s.map=i,s.normalMap=a,s.color.set(14207160),s.normalScale.set(.35,.35),s.needsUpdate=!0}catch{}}async loadModel(e){const t=this.models[e];if(!t||this.loadedModel===e)return;this.events.onProgress?.("Loading the model",0);const[{GLTFLoader:i},{MeshoptDecoder:a}]=await Promise.all([se(()=>import("./OONBaYK-.js"),__vite__mapDeps([0,1]),import.meta.url),se(()=>import("./D1p65Os6.js"),[],import.meta.url)]),s=new i;s.setMeshoptDecoder(a);const o=await s.loadAsync(t);if(this.disposed)return;o.scene.updateMatrixWorld(!0);const r=[],n=[],h=[],g=[],d=new P,y=new C;o.scene.traverse(f=>{const I=f;if(!I.isMesh)return;const F=I.geometry,l=F.getAttribute("position"),p=F.getAttribute("color"),v=F.getAttribute("normal"),M=new ge().getNormalMatrix(I.matrixWorld),_=r.length/3,S=I.material.color;for(let m=0;m<l.count;m++)d.fromBufferAttribute(l,m).applyMatrix4(I.matrixWorld),r.push(d.x,d.y,d.z),v?d.fromBufferAttribute(v,m).applyMatrix3(M).normalize():d.set(0,0,0),n.push(d.x,d.y,d.z),p?y.fromBufferAttribute(p,m):y.copy(S||new C(.8,.7,.3)),y.convertLinearToSRGB(),h.push(y.r,y.g,y.b);const u=F.getIndex();if(u)for(let m=0;m<u.count;m++)g.push(_+u.getX(m));else for(let m=0;m<l.count;m++)g.push(_+m)});const E=new $e;for(let f=0;f<r.length;f+=3)E.expandByPoint(d.set(r[f],r[f+1],r[f+2]));const A=E.getSize(new P),T=E.getCenter(new P),c=2.1/Math.max(A.y,A.x*1.15,A.z*1.15),R=new Float32Array(r.length);for(let f=0;f<r.length;f+=3)R[f]=(r[f]-T.x)*c,R[f+1]=(r[f+1]-E.min.y)*c,R[f+2]=(r[f+2]-T.z)*c;const k=new Uint32Array(g),x=n.some(f=>f!==0),b=new ee;b.setAttribute("position",new W(R.slice(),3)),b.setIndex(new W(k,1)),x?b.setAttribute("normal",new W(new Float32Array(n),3)):b.computeVertexNormals(),this.bodyRest=R,this.orb&&(this.orb.removeFromParent(),this.orb.geometry.dispose()),this.orb=new B(b,this.orbMaterial),this.orb.castShadow=!0,this.orb.renderOrder=-1,this.globe.add(this.orb),this.loadedModel=e,this.post({id:0,kind:"figure-data",key:e,mesh:{position:R.slice(),index:k.slice(),color:new Float32Array(h),normal:x?new Float32Array(n):null}})}buildMaterials(){const e=this.shared;e.tStones={value:null},e.uWidth={value:1},e.uRows={value:1},e.tEnv={value:null},e.tBack={value:this.backTarget.texture},e.uMVP={value:new Xe},e.uLocalToWorld={value:new ge},e.uCamLocal={value:new P},e.uBounces={value:5},e.uRefraction={value:1},e.uFire={value:1},e.uSaturation={value:1},e.uScale={value:.03},e.uSparkle={value:1},e.uLampEdge={value:new L(.9988,.9996)},e.uLightDir={value:[new P,new P,new P]},e.uLightColor={value:[new C,new C,new C]},e.uBaseReflect={value:new C},e.uBaseDiffuse={value:new C},e.uBaseTransmit={value:new C},e.uBaseEmit={value:new C},e.uBaseIor={value:1},e.uRoomGain={value:1.25},e.uRoomCap={value:4},e.uMotion={value:0},e.uTime={value:0},e.uAssemble={value:1},this.tracedMaterial=new U({uniforms:{...e,uBackPass:{value:0}},vertexShader:Me,fragmentShader:ye}),this.backMaterial=new U({uniforms:{...e,uBackPass:{value:1},tBack:{value:null}},vertexShader:Me,fragmentShader:ye}),this.causticMaterial=new U({uniforms:{tStones:e.tStones,uWidth:e.uWidth,uRows:e.uRows,uStrength:{value:1}},vertexShader:xt,fragmentShader:Mt,blending:Je,premultipliedAlpha:!0,transparent:!0,depthTest:!1,depthWrite:!1,side:Ke})}buildRoom(){const e=new B(new re(4.6,4.5,.22,96,1),new ve({color:7029795,roughness:.55,metalness:0,envMapIntensity:.9}));e.position.y=-.11,e.receiveShadow=!0,this.table.add(e),this.scene.add(this.table),this.orbMaterial=new be({color:16762200,roughness:.2,metalness:1}),this.orbMaterial.name="orb";const t=new ve({color:14263361,roughness:.25,metalness:1});if(this.subject==="globe"){const s=new B(new Ze(.46,.065,24,96),t);s.rotation.x=Math.PI/2,s.position.y=.065,s.castShadow=!0,s.receiveShadow=!0,this.stand.add(s),this.tilt.position.set(0,le,0),this.tilt.rotation.z=-23.4*Math.PI/180,this.globe.rotation.y=.4,this.orb=new B(new et(.9985,128,80),this.orbMaterial),this.orb.renderOrder=-1,this.globe.add(this.orb)}else if(this.subject==="figure"){const s=new B(new re(1.12,1.18,.09,96),t);s.position.y=.045,s.castShadow=!0,s.receiveShadow=!0,this.stand.add(s),this.tilt.position.set(0,.085,0)}else this.orb=new B(new re(1.32,1.38,.07,96),this.orbMaterial),this.orb.position.y=-.035,this.orb.receiveShadow=!0,this.globe.add(this.orb),this.tilt.position.set(0,.075,0);this.scene.add(this.stand),this.tilt.add(this.globe),this.scene.add(this.tilt),this.backScene.add(this.backGlobe),this.causticScene.add(this.causticGlobe),this.backGlobe.matrixAutoUpdate=!1,this.causticGlobe.matrixAutoUpdate=!1,this.tilt.add(this.lamp);const i=new tt(16773596,130,0,.26,.5,2);i.castShadow=!0;const a=q[this.params.quality]||q.medium;i.shadow.mapSize.set(a.shadow,a.shadow),i.shadow.camera.near=3,i.shadow.camera.far=14,i.shadow.bias=-4e-4,i.shadow.radius=5,i.map=this.causticTarget.texture,this.keyLight=i,this.scene.add(i,i.target),this.fillLight=new it(13623551,.5),this.fillLight.position.set(-4,3,-2),this.scene.add(this.fillLight)}post(e,t=[]){this.worker?.postMessage(e,t)}rebuild(){const e=this.params,t=++this.job,i={count:e.count,seed:e.seed,variety:e.variety,gap:e.gap,height:e.height,irregularity:e.irregularity,fill:e.fill,facets:e.facets};return this.subject==="globe"?this.post({id:t,kind:"globe",set:i,earth:{palette:e.palette,cutMix:e.cutMix,detail:e.detail,relief:e.relief},maxRows:this.maxRows}):this.subject==="figure"?this.post({id:t,kind:"figure",key:e.model,set:i,figure:{palette:e.palette,cutMix:e.cutMix,detail:e.detail,match:e.match},maxRows:this.maxRows}):this.post({id:t,kind:"stone",recipe:{...e.recipe,color:e.recipe.color?[...e.recipe.color]:null}}),new Promise(a=>{this.waiting=a})}onReply(e){this.disposed||e.id!==this.job||(e.kind==="progress"?this.events.onProgress?.(e.label,e.done):e.kind==="packed"?(this.lift=e.info?.lift||0,this.show(e.packed),Object.assign(this.measured,{stones:e.packed.stones,triangles:e.packed.triangles,buildMs:e.ms}),this.events.onBuilt?.({stones:e.packed.stones,triangles:e.packed.triangles,ms:e.ms,info:e.info}),this.waiting?.(),this.waiting=null):e.kind==="report"?this.events.onReport?.(e.report):(this.events.onProgress?.(e.message,1),this.waiting?.(),this.waiting=null))}show(e){for(const a of[this.gemMesh,this.backMesh,this.causticMesh])a?.removeFromParent();this.gemMesh?.geometry.dispose(),this.stoneTexture?.dispose(),this.packed=e;const t=new ee;t.setAttribute("position",new W(e.position,3)),t.setAttribute("ref",new W(e.ref,2)),t.setIndex(new W(e.index,1)),t.boundingSphere=new st(new P(0,this.subject==="globe"?0:1,0),3);const i=new at(e.table,e.width*e.blocks,e.rows,ot,he);if(i.needsUpdate=!0,this.stoneTexture=i,this.shared.tStones.value=i,this.shared.uWidth.value=e.width,this.shared.uRows.value=e.rows,this.shared.uScale.value=e.scale,this.subject==="figure"&&this.orb&&this.bodyRest){const a=this.orb.geometry.getAttribute("position"),s=this.orb.geometry.getAttribute("normal"),o=e.scale*.42;for(let r=0;r<a.count;r++)a.setXYZ(r,this.bodyRest[r*3]-s.getX(r)*o,this.bodyRest[r*3+1]-s.getY(r)*o,this.bodyRest[r*3+2]-s.getZ(r)*o);a.needsUpdate=!0}this.gemMesh=new B(t,this.tracedMaterial),this.gemMesh.position.y=this.subject==="stone"?this.lift:0,this.backMesh=new B(t,this.backMaterial),this.causticMesh=new B(t,this.causticMaterial),this.causticMesh.position.y=this.gemMesh.position.y,this.gemMesh.frustumCulled=!1,this.globe.add(this.gemMesh),this.backGlobe.add(this.backMesh),this.causticGlobe.add(this.causticMesh),this.params.motion==="assemble"&&(this.assemble=0),this.applyParams(),this.running||this.render(0)}async set(e){const t=this.params;this.params={...t,...e};const i=this.params;if(e.quality&&e.quality!==t.quality&&q[e.quality]){const s=q[e.quality];i.count=this.subject==="figure"?s.figure:s.globe,i.facets=s.facets,i.bounces=s.bounces,this.maxPixelRatio=Math.min(window.devicePixelRatio||1,s.pixelRatio),this.pixelRatio=this.maxPixelRatio,this.keyLight.shadow.mapSize.set(s.shadow,s.shadow),this.keyLight.shadow.map?.dispose(),this.keyLight.shadow.map=null,this.resize()}e.orb&&e.orb!==t.orb&&X[e.orb]&&(i.orbColor=X[e.orb].color,i.glow=X[e.orb].glow),e.environment&&e.environment!==t.environment&&await this.loadEnvironment(e.environment),e.motion==="assemble"&&(this.assemble=0),this.subject==="figure"&&i.model!==t.model&&await this.loadModel(i.model),(this.subject==="stone"?JSON.stringify(i.recipe)!==JSON.stringify(t.recipe):nt.some(s=>i[s]!==t[s]))?await this.rebuild():this.applyParams()}applyParams(){const e=this.params,t=this.shared;t.uBounces.value=Math.round(e.bounces),t.uRefraction.value=e.refraction,t.uFire.value=e.fire,t.uSaturation.value=e.saturation,t.uSparkle.value=e.sparkle/Math.max(.35,e.lampSize),t.uRoomGain.value=1.6*e.roomLight,t.uMotion.value=e.motion==="breathe"?1:e.motion==="wave"?2:e.motion==="assemble"?3:0;const i=2.4*Math.PI/180*Math.max(.2,e.lampSize);t.uLampEdge.value.set(Math.cos(i*1.2),Math.cos(i*.7));const a=t.uLightDir.value,s=t.uLightColor.value;[[82,48,[46,42,36]],[-62,33.4,[22,27,38]],[-165,53,[30,26,20]]].forEach(([c,R,k],x)=>{const b=(c+e.lampAngle)*Math.PI/180,f=Math.min(88,Math.max(6,R+e.lampHeight))*Math.PI/180;a[x].set(Math.cos(f)*Math.sin(b),Math.sin(f),Math.cos(f)*Math.cos(b)),s[x].setRGB(k[0]*(1+.28*e.warmth),k[1],k[2]*(1-.28*e.warmth))});const r=this.subject==="globe"?le:this.subject==="figure"?1.1:.2;this.keyLight.position.copy(a[0]).multiplyScalar(7.8).add(new P(0,r,0)),this.keyLight.target.position.set(0,r-.5,0),this.keyLight.intensity=130*e.keyLight,this.keyLight.color.setRGB(1+.1*e.warmth,.945,.86-.14*e.warmth),this.fillLight.intensity=.5*e.roomLight;const n=X[e.orb]||X.gold,h=new C(e.orbColor),g=n.kind==="clear"||n.kind==="none",d=t.uBaseReflect.value,y=t.uBaseDiffuse.value,E=t.uBaseTransmit.value,A=t.uBaseEmit.value;if(d.setScalar(0),y.setScalar(0),E.setScalar(0),n.kind==="metal"){const c=h.clone().lerp(new C(1,1,1),.7);d.copy(c).multiplyScalar(.8),y.copy(c).multiplyScalar(.14)}else n.kind==="matte"?(y.copy(h).multiplyScalar(n.albedo),d.setScalar(.04+.3*(1-n.roughness)*(1-Math.max(h.r,h.g,h.b)))):E.copy(h).lerp(new C(1,1,1),.5);A.copy(h).multiplyScalar(e.glow),t.uBaseIor.value=n.ior;const T=this.orbMaterial;T.color.copy(h),n.kind==="metal"&&this.subject!=="stone"&&T.color.multiplyScalar(.38),T.metalness=n.kind==="metal"?1:0,T.roughness=n.roughness,T.emissive.copy(h),T.emissiveIntensity=e.glow,T.transparent=n.kind==="clear",T.opacity=n.kind==="clear"?.16:1,T.depthWrite=n.kind!=="clear",T.clearcoat=n.kind==="matte"?.6:0,this.orb&&(this.orb.visible=n.kind!=="none",this.orb.castShadow=!g&&this.subject!=="stone"),this.lamp.color.copy(h),this.lamp.intensity=e.glow*3,this.causticMaterial.uniforms.uStrength.value=g?1:0,this.gemMesh&&(this.gemMesh.castShadow=!g),this.table.visible=e.table,this.stand.visible=e.table,this.scene.backgroundBlurriness=e.backgroundBlur,this.scene.backgroundIntensity=.75*e.roomLight,this.scene.environmentIntensity=.85*e.roomLight,this.renderer.toneMappingExposure=e.exposure,this.bloom.strength=e.bloom,this.bloom.enabled=e.bloom>.01,this.running||this.render(0)}setImmersive(e){this.controls.enableZoom=e,this.renderer.domElement.style.touchAction=e?"none":"pan-y"}lookAt(e,t,i=2.1){if(this.subject!=="globe")return;const a=new P(...ht(e,t)),s=this.camera.position.clone().sub(this.tilt.position);let o=0,r=-2;const n=s.clone().setY(0).normalize(),h=new P;for(let A=0;A<720;A++){const T=A*Math.PI/360;h.copy(a).applyAxisAngle(new P(0,1,0),T).applyEuler(this.tilt.rotation);const c=h.clone().setY(0).normalize().dot(n);c>r&&(r=c,o=T)}h.copy(a).applyAxisAngle(new P(0,1,0),o).applyEuler(this.tilt.rotation);const g=Math.max(.12,Math.asin(Math.max(-1,Math.min(1,h.y)))),d=Math.cos(g),y=new P(n.x*d,Math.sin(g),n.z*d).multiplyScalar(i).add(this.tilt.position);let E=this.globe.rotation.y%(Math.PI*2);o-E>Math.PI&&(E+=Math.PI*2),E-o>Math.PI&&(E-=Math.PI*2),this.params.spin=0,this.flight={t:0,fromY:E,toY:o,from:this.camera.position.clone(),to:y},this.running||(this.flight.t=1,this.render(0))}resize(){const e=Math.max(1,this.container.clientWidth),t=Math.max(1,this.container.clientHeight);this.renderer.setPixelRatio(this.pixelRatio),this.renderer.setSize(e,t,!1),this.composer.setPixelRatio(this.pixelRatio),this.composer.setSize(e,t),this.backTarget.setSize(Math.round(e*this.pixelRatio),Math.round(t*this.pixelRatio)),this.camera.aspect=e/t,this.camera.fov=e<t?Math.min(60,34*Math.pow(t/e,.75)):34,this.camera.updateProjectionMatrix(),this.running||this.render(0)}start(){if(this.running||this.disposed)return;this.running=!0,this.last=performance.now();const e=t=>{if(!this.running)return;this.frame=requestAnimationFrame(e);const i=(t-this.last)/1e3,a=Math.min(.1,i);this.last=t,this.render(a),this.measure(i)};this.frame=requestAnimationFrame(e)}stop(){this.running=!1,cancelAnimationFrame(this.frame)}measure(e){if(this.fpsFrames++,this.fpsTime+=e,this.worst=Math.max(this.worst,e*1e3),this.fpsTime<.5)return;const t=this.fpsFrames/this.fpsTime,i=this.worst;this.fpsFrames=0,this.fpsTime=0,this.worst=0,this.params.autoResolution?t<28&&this.pixelRatio>.6?++this.slowStreak>=3&&(this.pixelRatio=Math.max(.6,this.pixelRatio*.8),this.slowStreak=0,this.resize()):(this.slowStreak=0,t>55&&this.pixelRatio<this.maxPixelRatio&&(this.pixelRatio=Math.min(this.maxPixelRatio,this.pixelRatio*1.12),this.resize())):this.pixelRatio!==this.maxPixelRatio&&(this.pixelRatio=this.maxPixelRatio,this.resize()),Object.assign(this.measured,{fps:t,pixelRatio:this.pixelRatio,worstMs:i}),this.events.onFps?.(t,this.pixelRatio,i)}render(e){if(!this.gemMesh||this.disposed)return;const t=this.renderer;if(this.time+=e,this.globe.rotation.y+=e*this.params.spin,this.flight){const h=this.flight;h.t=Math.min(1,h.t+e/1.4);const g=h.t*h.t*(3-2*h.t);this.globe.rotation.y=h.fromY+(h.toY-h.fromY)*g,this.camera.position.lerpVectors(h.from,h.to,g),h.t>=1&&(this.flight=null)}this.assemble<1&&(this.assemble=Math.min(1,this.assemble+e/5)),this.shared.uTime.value=this.time,this.shared.uAssemble.value=this.assemble,this.controls.update(),this.scene.updateMatrixWorld(),this.camera.updateMatrixWorld();const i=this.globe.matrixWorld;this.backGlobe.matrix.copy(i),this.backGlobe.matrixWorldNeedsUpdate=!0,this.causticGlobe.matrix.copy(i),this.causticGlobe.matrixWorldNeedsUpdate=!0;const a=this.shared;a.uLocalToWorld.value.setFromMatrix4(i),a.uCamLocal.value.copy(this.camera.position).applyMatrix4(i.clone().invert()),a.uMVP.value.multiplyMatrices(this.camera.projectionMatrix,this.camera.matrixWorldInverse).multiply(i);const s=this.subject==="globe"&&a.uBaseTransmit.value.g>0,o=t.getClearColor(new C),r=t.getClearAlpha();s&&(t.setRenderTarget(this.backTarget),t.setClearColor(this.black,0),t.clear(),t.render(this.backScene,this.camera));const n=this.keyLight.shadow.camera;this.keyLight.shadow.updateMatrices(this.keyLight),t.setRenderTarget(this.causticTarget),t.setClearColor(16777215,1),t.clear(),s&&t.render(this.causticScene,n),t.setRenderTarget(null),t.setClearColor(o,r),this.composer.render(e)}replay(){this.assemble=0}async screenshot(e="image/png",t=.92){return this.render(0),await new Promise(i=>this.renderer.domElement.toBlob(i,e,t))}async exportGLB(){const{GLTFExporter:e}=await se(async()=>{const{GLTFExporter:c}=await import("./Df2QH458.js");return{GLTFExporter:c}},__vite__mapDeps([2,1]),import.meta.url),t=this.packed,i=new V;i.name="lapidary";const a=t.index.length/3,s=new Float32Array(a*9),o=new Float32Array(a*9),r=new Uint32Array(a);for(let c=0;c<a;c++)r[c]=c;const n=c=>t.species[t.ref[t.index[c*3]*2]];r.sort((c,R)=>n(c)-n(R));const h=new ee,g=[];let d=0,y=-1;const E=c=>(c%t.rows*t.width*t.blocks+Math.floor(c/t.rows)*t.width)*4;for(let c=0;c<a;c++){const R=r[c],k=n(R);if(k!==y){y>=0&&h.addGroup(d,c*3-d,g.length-1);const x=lt[k],b=new be({color:16777215,roughness:x.milk>.4?.25:0,metalness:0,transmission:1-x.milk,ior:x.ior});b.name=x.key;const f=new C().setRGB(x.color[0],x.color[1],x.color[2],oe);x.milk>.4?b.color.copy(f):b.attenuationColor=f,b.thickness=t.scale*1.6,b.attenuationDistance=t.scale*2.2,b.dispersion=x.dispersion*20/(x.ior-1),g.push(b),d=c*3,y=k}for(let x=0;x<3;x++){const b=t.index[R*3+x];s.set(t.position.subarray(b*3,b*3+3),c*9+x*3);const f=E(t.ref[b*2])+(K+t.ref[b*2+1])*4;o.set(t.table.subarray(f,f+3),c*9+x*3)}}y>=0&&h.addGroup(d,a*3-d,g.length-1),h.setAttribute("position",new W(s,3)),h.setAttribute("normal",new W(o,3));const A=new B(h,g);if(A.name="stones",i.add(A),this.orb?.visible){const c=new B(this.orb.geometry,this.orbMaterial);c.position.copy(this.orb.position),c.name="setting",i.add(c)}const T=await new e().parseAsync(i,{binary:!0});return h.dispose(),new Blob([T],{type:"model/gltf-binary"})}dispose(){this.disposed=!0,this.stop(),this.worker?.terminate(),this.observer?.disconnect(),this.controls?.dispose(),this.scene.traverse(e=>{e.geometry?.dispose()});for(const e of this.envCache.values())e.dispose();this.stoneTexture?.dispose(),this.backTarget?.dispose(),this.causticTarget?.dispose(),this.composer?.dispose(),this.renderer?.dispose(),this.renderer?.domElement.remove()}}export{Tt as GemScene};
