'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import { Box, Camera, Pause, Play, RotateCcw, Scan, Sparkles, Upload, ZoomIn, ZoomOut } from 'lucide-react';
import type { ArDancePreset, ArStudioConfig } from '@coding-club/content-schema/sections';
import SectionHeadingText from './SectionHeadingText';
import type { ArModeState, ArStudioSceneHandle, UploadedModelInfo } from './ArStudioScene';
import '../../styles/ar-studio.css';

const ArStudioScene = dynamic(() => import('./ArStudioScene'), { ssr: false });

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Interactive 3D dancing stage, AR viewer (WebXR / Camera AR / iOS Quick Look) and client-side .glb uploader.
 * Copy, default move and available moves come from CMS config (ar-studio.json); null renders an empty state.
 */
export default function ArStudio({
  title,
  config,
  vertical,
}: {
  title?: string;
  config: ArStudioConfig | null;
  vertical: string;
}) {
  const sceneRef = useRef<ArStudioSceneHandle | null>(null);
  const usdzAnchorRef = useRef<HTMLAnchorElement>(null);
  const usdzUrlRef = useRef<string | null>(null);

  const [activeMove, setActiveMove] = useState<ArDancePreset>(config?.defaultMove ?? 'bounce');
  const [playing, setPlaying] = useState(true);
  const [scale, setScale] = useState(1);
  const [arMode, setArMode] = useState<ArModeState>('studio');
  const [caps, setCaps] = useState({ webxr: false, camera: false, ios: false });
  const [uploadedModel, setUploadedModel] = useState<UploadedModelInfo | null>(null);
  const [danceBesideModel, setDanceBesideModel] = useState(false);
  const [activeClipIndex, setActiveClipIndex] = useState(0);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<{ text: string; isError: boolean } | null>(null);
  const [webglFailed, setWebglFailed] = useState(false);
  const [busyAr, setBusyAr] = useState(false);

  useEffect(() => {
    if (config?.defaultMove) setActiveMove(config.defaultMove);
  }, [config?.defaultMove]);

  useEffect(() => {
    return () => {
      if (usdzUrlRef.current) URL.revokeObjectURL(usdzUrlRef.current);
    };
  }, []);

  const handleCapabilities = useCallback((next: { webxr: boolean; camera: boolean; ios: boolean }) => {
    setCaps(next);
  }, []);

  const handleStatus = useCallback((text: string | null, isError = false) => {
    setStatus(text ? { text, isError } : null);
  }, []);

  const handleWebglError = useCallback(() => {
    setWebglFailed(true);
  }, []);

  const changeScale = useCallback((delta: number) => {
    setScale((s) => Math.max(0.4, Math.min(2.2, Math.round((s + delta) * 100) / 100)));
  }, []);

  const handleFile = async (file: File | undefined) => {
    if (!file || !sceneRef.current) return;
    setActiveClipIndex(0);
    await sceneRef.current.loadGlbFile(file);
  };

  const launchAr = async () => {
    if (!sceneRef.current) return;
    setBusyAr(true);
    try {
      await sceneRef.current.enterAr();
    } finally {
      setBusyAr(false);
    }
  };

  const launchQuickLook = async () => {
    if (!sceneRef.current || !usdzAnchorRef.current) return;
    setBusyAr(true);
    handleStatus('Preparing AR Quick Look (.usdz)...', false);
    try {
      if (usdzUrlRef.current) URL.revokeObjectURL(usdzUrlRef.current);
      const url = await sceneRef.current.exportUsdzUrl();
      usdzUrlRef.current = url;
      usdzAnchorRef.current.href = url;
      usdzAnchorRef.current.click();
      handleStatus(null);
    } catch {
      handleStatus('Could not export USDZ for iOS Quick Look on this model.', true);
    } finally {
      setBusyAr(false);
    }
  };

  const heading = (title || 'AR STUDIO').toUpperCase();

  return (
    <section id="section-ar-studio" className="ar-studio ssn-scroll-panel" aria-label={`${vertical} AR Studio`}>
      <div className="ar-studio__inner">
        <header className="ar-studio__heading">
          <p>
            ssn@codingclub:~$ <b>xr-studio_</b>
          </p>
          <h2>
            <em>//</em> <SectionHeadingText text={heading} />
          </h2>
          {config && (
            <>
              <p className="ar-studio__headline">{config.headline}</p>
              <p className="ar-studio__desc">{config.description}</p>
            </>
          )}
        </header>

        {!config ? (
          <div className="ar-studio__empty" role="status">
            <span aria-hidden="true">◇</span>
            <h3>Spatial stage is being prepared.</h3>
            <p>Interactive 3D choreography and AR previews will appear here once published in CMS Studio.</p>
          </div>
        ) : (
          <div className="ar-studio__desk">
            <div className="ar-studio__stage-card">
              <div className="ar-studio__stage-bar">
                <span className="ar-studio__stage-dots" aria-hidden="true">
                  <i />
                  <i />
                  <i />
                </span>
                <span>
                  {uploadedModel
                    ? `MODEL: ${uploadedModel.name}`
                    : `STAGE: AXL-03 · ${config.moves.find((m) => m.id === activeMove)?.label.toUpperCase() ?? activeMove.toUpperCase()}`}
                </span>
                <span className={`ar-studio__badge ${arMode !== 'studio' ? 'ar-studio__badge--ar' : ''}`}>
                  {arMode === 'webxr-ar' ? 'WebXR AR' : arMode === 'camera-ar' ? 'Camera AR' : `${Math.round(scale * 100)}%`}
                </span>
              </div>

              {webglFailed ? (
                <div className="ar-studio__viewport">
                  <div className="ar-studio__fallback" role="status">
                    <Box size={32} />
                    <strong>WebGL is unavailable in this browser.</strong>
                    <span>Enable hardware acceleration or try a modern browser to view the 3D &amp; AR stage.</span>
                  </div>
                </div>
              ) : (
                <ArStudioScene
                  sceneRef={sceneRef}
                  moves={config.moves}
                  activeMove={activeMove}
                  onSelectMove={setActiveMove}
                  playing={playing}
                  onTogglePlay={() => setPlaying((p) => !p)}
                  scale={scale}
                  onChangeScale={changeScale}
                  uploadedModel={uploadedModel}
                  danceBesideModel={danceBesideModel}
                  activeClipIndex={activeClipIndex}
                  onModeChange={setArMode}
                  onCapabilities={handleCapabilities}
                  onModelLoaded={(info) => {
                    setUploadedModel(info);
                    if (!info) setDanceBesideModel(false);
                  }}
                  onStatus={handleStatus}
                  onWebglError={handleWebglError}
                />
              )}

              <div className="ar-studio__stage-foot">
                <span>Drag to orbit · scroll to zoom · right-drag to pan</span>
                <div className="ar-studio__hud-group">
                  <button
                    type="button"
                    className="ar-studio__btn"
                    onClick={() => changeScale(-0.15)}
                    aria-label="Zoom out model scale"
                  >
                    <ZoomOut size={14} /> −
                  </button>
                  <button
                    type="button"
                    className="ar-studio__btn"
                    onClick={() => changeScale(0.15)}
                    aria-label="Zoom in model scale"
                  >
                    <ZoomIn size={14} /> +
                  </button>
                  <button
                    type="button"
                    className="ar-studio__btn"
                    onClick={() => {
                      setScale(1);
                      sceneRef.current?.resetCamera();
                    }}
                  >
                    <RotateCcw size={14} /> Reset view
                  </button>
                </div>
              </div>
            </div>

            <aside className="ar-studio__panel" aria-label="3D and AR controls">
              <div className="ar-studio__card">
                <div className="ar-studio__card-head">
                  <span className="ar-studio__card-eyebrow">01 / CHOREOGRAPHY</span>
                  <Sparkles size={15} aria-hidden="true" />
                </div>
                <h3>{uploadedModel ? 'Model Playback' : 'Switch Dance Moves'}</h3>

                {(!uploadedModel || danceBesideModel) ? (
                  <div className="ar-studio__moves" role="group" aria-label="Dance moves">
                    {config.moves.map((move, index) => (
                      <button
                        key={move.id}
                        type="button"
                        className="ar-studio__move-btn"
                        aria-pressed={activeMove === move.id}
                        onClick={() => {
                          setActiveMove(move.id);
                          setPlaying(true);
                        }}
                      >
                        <span className="ar-studio__move-num">{String(index + 1).padStart(2, '0')}</span>
                        <span className="ar-studio__move-label">{move.label}</span>
                        {move.tempo && <span className="ar-studio__move-tempo">{move.tempo}</span>}
                      </button>
                    ))}
                  </div>
                ) : null}

                {uploadedModel && (
                  <div className="ar-studio__glb-meta" style={{ marginTop: danceBesideModel ? 10 : 0 }}>
                    <strong>Custom GLB active: {uploadedModel.name}</strong>
                    <span>
                      {formatBytes(uploadedModel.sizeBytes)} · {uploadedModel.meshCount}{' '}
                      {uploadedModel.meshCount === 1 ? 'mesh' : 'meshes'}
                      {uploadedModel.clips.length > 0
                        ? ` · ${uploadedModel.clips.length} animation${uploadedModel.clips.length === 1 ? '' : 's'}`
                        : ' · Turntable preview'}
                    </span>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 6, cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={danceBesideModel}
                        onChange={(e) => setDanceBesideModel(e.target.checked)}
                      />
                      <span>Keep Studio Dancer beside model (solid collision)</span>
                    </label>
                    {uploadedModel.clips.length > 1 && (
                      <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                        <span>Animation clip</span>
                        <select
                          value={activeClipIndex}
                          onChange={(e) => setActiveClipIndex(Number(e.target.value))}
                          style={{
                            padding: '6px 8px',
                            borderRadius: 5,
                            border: '1px solid #8ea692',
                            background: '#fffdf7',
                            font: 'inherit',
                          }}
                        >
                          {uploadedModel.clips.map((name, i) => (
                            <option key={`${name}-${i}`} value={i}>
                              {name}
                            </option>
                          ))}
                        </select>
                      </label>
                    )}
                  </div>
                )}

                <div className="ar-studio__transport">
                  <button type="button" className="ar-studio__btn" onClick={() => setPlaying((p) => !p)}>
                    {playing ? <Pause size={14} /> : <Play size={14} />}
                    {playing ? 'Pause motion' : 'Resume motion'}
                  </button>
                  {uploadedModel && (
                    <button
                      type="button"
                      className="ar-studio__btn ar-studio__btn--pink"
                      onClick={() => sceneRef.current?.resetToDancer()}
                    >
                      <RotateCcw size={14} /> Back to Studio Dancer
                    </button>
                  )}
                </div>
              </div>

              <div className="ar-studio__card">
                <div className="ar-studio__card-head">
                  <span className="ar-studio__card-eyebrow">02 / AUGMENTED REALITY</span>
                  <Scan size={15} aria-hidden="true" />
                </div>
                <h3>AR Viewer Mode</h3>
                <p className="ar-studio__ar-copy">
                  {caps.webxr
                    ? 'WebXR Spatial AR is ready on this device. Place the active 3D model on a real surface.'
                    : caps.camera
                      ? 'Launch live camera passthrough AR to place the dancer or your uploaded .glb in your room.'
                      : 'Preview in 3D here, or open on a mobile browser for live camera / WebXR AR.'}
                </p>
                <div className="ar-studio__ar-actions">
                  {arMode === 'studio' ? (
                    <button
                      type="button"
                      className="ar-studio__btn ar-studio__btn--primary"
                      disabled={busyAr || webglFailed}
                      onClick={() => void launchAr()}
                    >
                      <Camera size={16} />
                      {busyAr ? 'Starting AR...' : caps.webxr ? 'Enter WebXR AR Mode' : 'Launch Camera AR Mode'}
                    </button>
                  ) : (
                    <button
                      type="button"
                      className="ar-studio__btn ar-studio__btn--primary"
                      onClick={() => void sceneRef.current?.exitAr()}
                    >
                      Exit AR Mode
                    </button>
                  )}

                  {caps.ios && (
                    <button
                      type="button"
                      className="ar-studio__btn ar-studio__btn--pink"
                      disabled={busyAr || webglFailed}
                      onClick={() => void launchQuickLook()}
                    >
                      <Box size={15} /> Open iOS AR Quick Look (.usdz)
                    </button>
                  )}
                  <a ref={usdzAnchorRef} rel="ar" download="cc-ar-model.usdz" style={{ display: 'none' }} aria-hidden="true">
                    <img alt="" />
                  </a>
                </div>
              </div>

              {config.allowCustomGlb && (
                <div className="ar-studio__card">
                  <div className="ar-studio__card-head">
                    <span className="ar-studio__card-eyebrow">03 / CUSTOM MODEL</span>
                    <Upload size={15} aria-hidden="true" />
                  </div>
                  <h3>Upload Any .GLB for AR</h3>
                  <label
                    className={`ar-studio__dropzone ${dragging ? 'ar-studio__dropzone--drag' : ''}`}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragging(false);
                      void handleFile(e.dataTransfer.files?.[0]);
                    }}
                  >
                    <input
                      type="file"
                      accept=".glb,.gltf"
                      aria-label="Upload a GLB or GLTF 3D model file"
                      onChange={(e) => {
                        void handleFile(e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                    <Upload size={20} style={{ margin: '0 auto', display: 'block', color: '#df4085' }} />
                    <strong>Drop a .glb file here or click to browse</strong>
                    <span>Runs locally in your browser (max 50 MB) · works directly in AR mode</span>
                  </label>
                </div>
              )}

              {status && (
                <p
                  role={status.isError ? 'alert' : 'status'}
                  className={`ar-studio__status ${status.isError ? 'ar-studio__status--error' : ''}`}
                >
                  {status.text}
                </p>
              )}
            </aside>
          </div>
        )}
      </div>
    </section>
  );
}
