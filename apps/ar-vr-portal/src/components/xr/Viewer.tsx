'use client';

import { useEffect, useRef, useState } from 'react';
import type { createViewer } from './runtime';
import './viewer.css';

const MAX_GLB_BYTES = 25 * 1024 * 1024;

export default function Viewer({ mode, title }: { mode: 'ar' | 'vr'; title: string }) {
  const ar = mode === 'ar';
  const host = useRef<HTMLDivElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const video = useRef<HTMLVideoElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const runtime = useRef<ReturnType<typeof createViewer> | null>(null);
  const stream = useRef<MediaStream | null>(null);
  const [ready, setReady] = useState(false);
  const [supported, setSupported] = useState(false);
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scale, setScale] = useState(70);
  const [message, setMessage] = useState('');
  const [cameraMode, setCameraMode] = useState(false);
  const [filename, setFilename] = useState('');
  const [loading, setLoading] = useState(false);

  function stopCamera() {
    stream.current?.getTracks().forEach((track) => track.stop());
    stream.current = null;
    if (video.current) video.current.srcObject = null;
  }

  function reset() {
    runtime.current?.reset();
    runtime.current?.scale(.7);
    setScale(70);
  }

  async function choose(file?: File) {
    if (!file || !runtime.current) return;
    if (file.size > MAX_GLB_BYTES) {
      setMessage('Choose a GLB smaller than 25 MB for mobile AR.');
      return;
    }
    setLoading(true);
    setMessage('Loading model…');
    try {
      await runtime.current.loadModel(file);
      setFilename(file.name);
      reset();
      setMessage('Model ready. Enter AR when you are ready to place it.');
    } catch (error) {
      setMessage(error instanceof Error ? `Could not load model. ${error.message}` : 'Could not read that GLB.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    let live = true;
    if (ar) void navigator.xr?.isSessionSupported('immersive-ar').then((ok) => live && setSupported(ok)).catch(() => {});
    const observer = new IntersectionObserver(async (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      try {
        const { createViewer } = await import('./runtime');
        if (!live || !host.current || !panel.current) return;
        runtime.current = createViewer(host.current, panel.current, mode, () => {
          stopCamera();
          setActive(false);
          setCameraMode(false);
          setMessage('');
          requestAnimationFrame(() => trigger.current?.focus({ preventScroll: true }));
        });
        runtime.current.scale(.7);
        setReady(true);
      } catch {
        if (live) setMessage('This browser needs WebGL 2 enabled to run the viewer.');
      }
    }, { rootMargin: '350px' });
    if (host.current) observer.observe(host.current);
    return () => {
      live = false;
      observer.disconnect();
      stopCamera();
      runtime.current?.dispose();
      runtime.current = null;
    };
  }, [ar, mode]);

  useEffect(() => {
    if (!active) return;
    const frame = panel.current;
    const fullscreenChanged = () => {
      if (!document.fullscreenElement) void runtime.current?.exit();
    };
    if (!ar) document.addEventListener('fullscreenchange', fullscreenChanged);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') void runtime.current?.exit();
    };
    window.addEventListener('keydown', escape);
    return () => {
      window.removeEventListener('keydown', escape);
      document.removeEventListener('fullscreenchange', fullscreenChanged);
      if (frame && document.fullscreenElement === frame) void document.exitFullscreen().catch(() => {});
    };
  }, [active, ar]);

  async function enter(cameraOnly = false) {
    const viewer = runtime.current;
    if (!viewer || busy) return;
    setBusy(true);
    setMessage('');
    try {
      if (ar && supported && !cameraOnly) {
        setActive(true);
        await viewer.enterXR();
        setMessage('Aim at a surface. Tap when the placement ring appears.');
      } else if (ar) {
        if (!navigator.mediaDevices?.getUserMedia) throw Error('Camera access requires HTTPS or localhost.');
        const feed = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
        if (runtime.current !== viewer) {
          feed.getTracks().forEach((track) => track.stop());
          return;
        }
        stream.current = feed;
        video.current!.srcObject = feed;
        await video.current!.play();
        viewer.setCameraPreview(true);
        setCameraMode(true);
        setActive(true);
        setMessage('Camera preview. Tap to move the model on screen.');
      } else {
        setActive(true);
        const sensor = window.DeviceOrientationEvent as typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };
        const permission = sensor?.requestPermission?.().catch(() => 'denied');
        void panel.current?.requestFullscreen?.().catch(() => {});
        if (sensor && (!permission || await permission === 'granted')) {
          viewer.enableMotion();
          setMessage('Turn your phone to aim.');
        } else setMessage('Drag to aim through the forest.');
      }
    } catch (error) {
      stopCamera();
      setActive(false);
      setCameraMode(false);
      setMessage(error instanceof Error ? `Could not start ${mode.toUpperCase()}. ${error.message}` : 'Unable to open the viewer.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section id={`section-${mode}-viewer`} className={`xr-studio xr-studio--${mode}`} aria-label={title}>
      <div className="xr-studio__inner">
        <header className="xr-studio__heading">
          <p>ssn@codingclub:~$ <b>{ar ? 'spatial-studio_' : 'forest-range_'}</b></p>
          <h2><em>//</em> {title}</h2>
          <p className="xr-studio__intro">{ar ? 'Meet AXL-03 on the spatial stage.' : 'Track incoming foxes across a low-poly forest clearing.'}</p>
        </header>

        <div className="xr-studio__desk">
          <div ref={panel} className={`xr-stage-card ${active ? 'xr-open' : ''}`}>
            <div className="xr-stage-bar">
              <span className="xr-dots" aria-hidden="true"><i /><i /><i /></span>
              <span>{filename ? `MODEL: ${filename}` : ar ? 'STAGE: AXL-03' : 'RANGE: PINE CLEARING'}</span>
              <span className={`xr-badge ${active ? 'xr-badge--active' : ''}`}>{active ? (ar ? 'AR LIVE' : 'LIVE') : `${scale}%`}</span>
            </div>
            <div className="xr-frame">
              <video ref={video} playsInline muted hidden={!cameraMode} />
              <div
                ref={host}
                className="xr-stage"
                tabIndex={0}
                role="group"
                aria-label={ar ? '3D model preview. Drag or use arrow keys to rotate.' : 'Forest clearing. Drag or use arrow keys to look around.'}
                onKeyDown={(event) => {
                  const move: Record<string, [number, number]> = { ArrowLeft: [-.12, 0], ArrowRight: [.12, 0], ArrowUp: [0, -.12], ArrowDown: [0, .12] };
                  if (move[event.key]) {
                    event.preventDefault();
                    runtime.current?.turn(...move[event.key]);
                  }
                }}
              />
              {cameraMode && <button className="xr-placement" aria-label="Move model" onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                const x = (event.clientX - rect.left - rect.width / 2) / rect.width;
                const y = (event.clientY - rect.top - rect.height / 2) / rect.height;
                runtime.current?.moveOnScreen(x, y);
              }} />}
              {cameraMode && <button className="xr-exit" type="button" onClick={() => void runtime.current?.exit()}>Exit AR</button>}
              {!ar && <span className="xr-cross" aria-hidden="true">+</span>}
              {active && !ar && <button className="xr-fire" onClick={() => setMessage(runtime.current?.fire() ? 'Hit!' : 'Miss')}>Fire</button>}
              {active && !ar && <button className="xr-exit" type="button" onClick={() => void runtime.current?.exit()}>Exit VR</button>}
            </div>
            <div className="xr-stage-foot"><span>{ar ? 'Drag to orbit · use scale controls · choose a GLB' : 'Drag to aim · Fire through the crosshair'}</span><button type="button" onClick={reset}>Reset view</button></div>
          </div>

          <aside className="xr-panel" aria-label={`${title} controls`}>
            {ar && <div className="xr-card">
              <span className="xr-eyebrow">01 / CUSTOM MODEL</span>
              <h3>Model library</h3>
              <p>{filename ? `Custom GLB active: ${filename}` : 'AXL-03 is loaded by default.'}</p>
              {!active && <label className="xr-upload">Choose a GLB up to 25 MB<input type="file" accept=".glb,model/gltf-binary" disabled={!ready || loading || busy} onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void choose(file); }} /></label>}
              {filename && <button type="button" className="xr-secondary" onClick={() => { runtime.current?.useRobot(); setFilename(''); reset(); }}>Use AXL-03</button>}
            </div>}
            {ar && <div className="xr-card">
              <span className="xr-eyebrow">02 / PLACEMENT</span>
              <h3>Scale model</h3>
              <label className="xr-range">{scale}%<input type="range" min="50" max="150" value={scale} onChange={(event) => { const next = Number(event.target.value); setScale(next); runtime.current?.scale(next / 100); }} /></label>
            </div>}
            <div className="xr-card">
              <span className="xr-eyebrow">{ar ? '03 / AUGMENTED REALITY' : '01 / FOREST RANGE'}</span>
              <h3>{ar ? 'AR Viewer Mode' : 'Start the hunt'}</h3>
              <p>{ar ? 'WebXR plane detection places models on supported surfaces. Camera preview is available on other mobile browsers.' : 'Fullscreen gyro aiming on supported phones, with drag controls on every device.'}</p>
              <button ref={trigger} className="xr-primary" disabled={!ready || busy || loading} onClick={() => active ? void runtime.current?.exit() : void enter()}>{busy ? `Starting ${mode.toUpperCase()}...` : active ? `Exit ${mode.toUpperCase()} Mode` : ar ? (supported ? 'Enter WebXR AR Mode' : 'Launch Camera AR Mode') : 'Enter VR Fullscreen'}</button>
              {ar && supported && !active && <button type="button" className="xr-secondary" disabled={!ready || busy || loading} onClick={() => void enter(true)}>Use camera preview instead</button>}
            </div>
            {message && <p className="xr-status" role="status">{message}</p>}
          </aside>
        </div>
      </div>
    </section>
  );
}
