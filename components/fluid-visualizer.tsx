'use client';

import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { MidiNote } from '@/hooks/use-midi';

interface FluidVisualizerProps {
  notes: MidiNote[];
}

export default function FluidVisualizer({ notes }: FluidVisualizerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const rendererRef = useRef<THREE.WebGLRenderer | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const uniformsRef = useRef<any>({});

  // Helper to map a midi note to a color
  const getNoteColor = (note: number) => {
    const hue = (note % 24) / 24; // Map roughly 2 octaves to hue
    const color = new THREE.Color().setHSL(hue, 0.8, 0.5);
    return color;
  };

  useEffect(() => {
    if (!containerRef.current) return;

    const container = containerRef.current;
    
    // Scene setup
    const scene = new THREE.Scene();
    const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    
    const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2)); // optimize performance
    container.appendChild(renderer.domElement);
    rendererRef.current = renderer;

    // Uniforms
    const uniforms = {
      uTime: { value: 0 },
      uResolution: { value: new THREE.Vector2(window.innerWidth, window.innerHeight) },
      uColors: { value: Array(10).fill(new THREE.Color(0,0,0)) },
      uPositions: { value: Array(10).fill(new THREE.Vector2(0,0)) },
      uIntensities: { value: Array(10).fill(0.0) },
      uNumActive: { value: 0 }
    };
    uniformsRef.current = uniforms;

    const vertexShader = `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position, 1.0);
      }
    `;

    // Complex fluid-like noise shader
    const fragmentShader = `
      uniform float uTime;
      uniform vec2 uResolution;
      uniform vec3 uColors[10];
      uniform vec2 uPositions[10];
      uniform float uIntensities[10];
      uniform int uNumActive;

      varying vec2 vUv;

      // 3D Simplex Noise
      vec3 mod289(vec3 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec4 mod289(vec4 x) { return x - floor(x * (1.0 / 289.0)) * 289.0; }
      vec4 permute(vec4 x) { return mod289(((x*34.0)+1.0)*x); }
      vec4 taylorInvSqrt(vec4 r) { return 1.79284291400159 - 0.85373472095314 * r; }

      float snoise(vec3 v) {
        const vec2  C = vec2(1.0/6.0, 1.0/3.0) ;
        const vec4  D = vec4(0.0, 0.5, 1.0, 2.0);

        vec3 i  = floor(v + dot(v, C.yyy) );
        vec3 x0 = v - i + dot(i, C.xxx) ;

        vec3 g = step(x0.yzx, x0.xyz);
        vec3 l = 1.0 - g;
        vec3 i1 = min( g.xyz, l.zxy );
        vec3 i2 = max( g.xyz, l.zxy );

        vec3 x1 = x0 - i1 + C.xxx;
        vec3 x2 = x0 - i2 + C.yyy;
        vec3 x3 = x0 - D.yyy;

        i = mod289(i);
        vec4 p = permute( permute( permute(
                   i.z + vec4(0.0, i1.z, i2.z, 1.0 ))
                 + i.y + vec4(0.0, i1.y, i2.y, 1.0 ))
                 + i.x + vec4(0.0, i1.x, i2.x, 1.0 ));

        float n_ = 0.142857142857;
        vec3  ns = n_ * D.wyz - D.xzx;

        vec4 j = p - 49.0 * floor(p * ns.z * ns.z);

        vec4 x_ = floor(j * ns.z);
        vec4 y_ = floor(j - 7.0 * x_ );

        vec4 x = x_ *ns.x + ns.yyyy;
        vec4 y = y_ *ns.x + ns.yyyy;
        vec4 h = 1.0 - abs(x) - abs(y);

        vec4 b0 = vec4( x.xy, y.xy );
        vec4 b1 = vec4( x.zw, y.zw );

        vec4 s0 = floor(b0)*2.0 + 1.0;
        vec4 s1 = floor(b1)*2.0 + 1.0;
        vec4 sh = -step(h, vec4(0.0));

        vec4 a0 = b0.xzyw + s0.xzyw*sh.xxyy ;
        vec4 a1 = b1.xzyw + s1.xzyw*sh.zzww ;

        vec3 p0 = vec3(a0.xy,h.x);
        vec3 p1 = vec3(a0.zw,h.y);
        vec3 p2 = vec3(a1.xy,h.z);
        vec3 p3 = vec3(a1.zw,h.w);

        vec4 norm = taylorInvSqrt(vec4(dot(p0,p0), dot(p1,p1), dot(p2, p2), dot(p3,p3)));
        p0 *= norm.x;
        p1 *= norm.y;
        p2 *= norm.z;
        p3 *= norm.w;

        vec4 m = max(0.6 - vec4(dot(x0,x0), dot(x1,x1), dot(x2,x2), dot(x3,x3)), 0.0);
        m = m * m;
        return 42.0 * dot( m*m, vec4( dot(p0,x0), dot(p1,x1), dot(p2,x2), dot(p3,x3) ) );
      }

      // Fractional Brownian Motion
      float fbm(vec3 x) {
        float v = 0.0;
        float a = 0.5;
        vec3 shift = vec3(100);
        for (int i = 0; i < 4; ++i) {
          v += a * snoise(x);
          x = x * 2.0 + shift;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 st = vUv;
        st = (st - 0.5) * 0.85 + 0.5; // Zoom in slightly
        float aspect = uResolution.x / uResolution.y;
        st.x *= aspect;

        vec3 color = vec3(0.0);

        // Radial movement from center
        vec3 p = vec3(st * 2.0, uTime * 0.2);

        // Add curl/warping
        vec3 q = vec3(fbm(p + vec3(0.0,0.0,uTime*0.4)), fbm(p + vec3(5.2,1.3,0.0)), 0.0);
        vec3 r = vec3(fbm(p + 3.0*q + vec3(1.7,9.2,0.0)), fbm(p + 3.0*q + vec3(8.3,2.8,uTime*0.4)), 0.0);
        float f = fbm(p + 3.0*r);

        float totalIntensity = 0.0;

        for(int i = 0; i < 10; i++) {
          if (i >= uNumActive) break;
          
          vec2 pos = uPositions[i];
          pos.x *= aspect;
          
          vec2 flowPos = st;
          vec2 dir = flowPos - pos;
          float distToCenter = length(dir);
          float angle = atan(dir.y, dir.x);
          
          // Fast moving fluid distortion expanding radially
          flowPos.x += cos(angle) * f * 0.4 * distToCenter;
          flowPos.y += sin(angle) * f * 0.4 * distToCenter;

          // Add some swirl
          flowPos.x += -sin(angle) * snoise(vec3(st * 4.0, uTime * 0.5)) * 0.2 * distToCenter;
          flowPos.y += cos(angle) * snoise(vec3(st * 4.0, uTime * 0.5)) * 0.2 * distToCenter;

          float dist = length(flowPos - pos);
          
          // Radial fade instead of vertical (make it larger for more immersive feel)
          float radialMask = smoothstep(1.5, 0.1, distToCenter);
          float intensity = uIntensities[i] * radialMask;
          totalIntensity += intensity;

          // Stringy fluid look - MASSIVE thickness
          float shape = smoothstep(0.4 + (f * 0.3), 0.0, dist);
          
          // Add detailed flow lines radiating outwards
          float lines = sin(dist * 30.0 - uTime * 15.0 + f * 10.0) * 0.5 + 0.5;
          lines *= smoothstep(0.6, 0.0, dist);

          vec3 baseColor = uColors[i];
          
          // Mix colors based on noise
          color += baseColor * (shape * 0.9 + lines * 0.6) * intensity;
          
          // Bright core
          color += baseColor * smoothstep(0.15, 0.0, dist) * (intensity * 2.0);
        }

        // Add some background subtle texture
        vec3 bg = vec3(0.02, 0.05, 0.1);
        bg += vec3(0.0, 0.02, 0.05) * f;

        color = mix(bg, color, min(totalIntensity, 1.0));

        // Enhancing the contrast and glow
        color = pow(color, vec3(0.8));

        gl_FragColor = vec4(color, 1.0);
      }
    `;

    const material = new THREE.ShaderMaterial({
      vertexShader,
      fragmentShader,
      uniforms,
      depthWrite: false,
      depthTest: false,
    });
    materialRef.current = material;

    const geometry = new THREE.PlaneGeometry(2, 2);
    const mesh = new THREE.Mesh(geometry, material);
    scene.add(mesh);

    // Animation Loop
    let animationFrameId: number;
    const clock = new THREE.Clock();

    const render = () => {
      uniforms.uTime.value = clock.getElapsedTime();
      renderer.render(scene, camera);
      animationFrameId = requestAnimationFrame(render);
    };
    render();

    // Resize handler
    const handleResize = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      renderer.setSize(w, h);
      uniforms.uResolution.value.set(w, h);
    };
    window.addEventListener('resize', handleResize);

    return () => {
      window.removeEventListener('resize', handleResize);
      cancelAnimationFrame(animationFrameId);
      container.removeChild(renderer.domElement);
      geometry.dispose();
      material.dispose();
      renderer.dispose();
    };
  }, []);

  // Update uniforms when notes change
  useEffect(() => {
    if (!materialRef.current) return;
    const uniforms = materialRef.current.uniforms;

    // Smoothly interpolate active state?
    // For now, hard set them. Can add lerping in render loop if needed.
    
    // Sort notes or handle them consistently. Let's just map up to 10
    const activeNotes = notes.slice(0, 10);
    uniforms.uNumActive.value = activeNotes.length;

    activeNotes.forEach((n, i) => {
      uniforms.uColors.value[i] = getNoteColor(n.note);
      
      // Semua not dimulai persis dari tengah layar
      const normalizedX = 0.5 + (n.note - 60) * 0.005; // Offset sangat sedikit supaya tidak sepenuhnya tumpang tindih
      uniforms.uPositions.value[i].set(normalizedX, 0.5); // Y di tengah persis
      
      // Velocity (0-127) to intensity (0-2.5) for bloom
      uniforms.uIntensities.value[i] = (n.velocity / 127) * 2.5;
    });

    // Zero out the rest
    for (let i = activeNotes.length; i < 10; i++) {
      uniforms.uIntensities.value[i] = 0;
    }
  }, [notes]);

  return <div ref={containerRef} className="absolute inset-0 z-0 bg-black overflow-hidden" />;
}
