import React, { useRef, useMemo, useState, useEffect } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, PerspectiveCamera, Environment, ContactShadows, RoundedBox } from '@react-three/drei';
import * as THREE from 'three';
import gsap from 'gsap';
import Cube from 'cubejs';

Cube.initSolver();

// --- RESPONSIVE ERROR MODAL ---
const ErrorModal = ({ message, onRestart }) => (
  <div style={{
    position: 'absolute', top: 0, left: 0, width: '100vw', height: '100vh',
    background: 'rgba(0,0,0,0.95)', zIndex: 2000, display: 'flex',
    alignItems: 'center', justifyContent: 'center', backdropFilter: 'blur(10px)',
    padding: '20px'
  }}>
    <div style={{
      width: '100%', maxWidth: '400px', padding: '30px', background: '#111', borderRadius: '20px',
      border: '1px solid #ff4500', textAlign: 'center', boxShadow: '0 0 50px rgba(255,69,0,0.2)'
    }}>
      <div style={{ fontSize: 'clamp(2rem, 8vw, 3.5rem)', marginBottom: '15px' }}>⚠️</div>
      <h2 style={{ color: '#fff', marginBottom: '10px', fontWeight: '900', fontSize: 'clamp(1.2rem, 5vw, 1.8rem)' }}>SOLVE FAILED</h2>
      <p style={{ color: '#aaa', lineHeight: '1.5', marginBottom: '25px', fontSize: '14px' }}>{message}</p>
      <button onClick={onRestart} style={{ padding: '12px 0', background: '#ff4500', color: '#fff', border: 'none', borderRadius: '5px', fontWeight: '900', cursor: 'pointer', width: '100%' }}>
        RESTART MAPPING
      </button>
    </div>
  </div>
);

const Cubelet = ({ position, cubeState, setCubeState, activeColor, innerRef, mappingMode }) => {
  const updateSticker = (face, index) => {
    if (!mappingMode) return;
    const newState = { ...cubeState };
    newState[face][index] = activeColor;
    setCubeState(newState);
  };

  const getIdx = (a, b) => (a + 1) + (b + 1) * 3;
  const stickers = [
    { face: 'f', pos: [0, 0, 0.48], rot: [0, 0, 0], show: position[2] === 1, idx: getIdx(position[0], -position[1]) },
    { face: 'b', pos: [0, 0, -0.48], rot: [0, Math.PI, 0], show: position[2] === -1, idx: getIdx(-position[0], -position[1]) },
    { face: 'u', pos: [0, 0.48, 0], rot: [-Math.PI / 2, 0, 0], show: position[1] === 1, idx: getIdx(position[0], position[2]) },
    { face: 'd', pos: [0, -0.48, 0], rot: [Math.PI / 2, 0, 0], show: position[1] === -1, idx: getIdx(position[0], -position[2]) },
    { face: 'r', pos: [0.48, 0, 0], rot: [0, Math.PI / 2, 0], show: position[0] === 1, idx: getIdx(-position[2], -position[1]) },
    { face: 'l', pos: [-0.48, 0, 0], rot: [0, -Math.PI / 2, 0], show: position[0] === -1, idx: getIdx(position[2], -position[1]) },
  ];

  return (
    <group position={position} ref={innerRef}>
      <RoundedBox args={[0.94, 0.94, 0.94]} radius={0.05} smoothness={4}>
        <meshPhysicalMaterial color="#0a0a0a" roughness={0.1} metalness={0.9} />
      </RoundedBox>
      {stickers.map((s, i) => s.show && (
        <mesh key={i} position={s.pos} rotation={s.rot} onClick={(e) => { e.stopPropagation(); updateSticker(s.face, s.idx); }}>
          <planeGeometry args={[0.8, 0.8]} />
          <meshBasicMaterial color={cubeState[s.face][s.idx]} />
        </mesh>
      ))}
    </group>
  );
};

export default function App() {
  const [activeColor, setActiveColor] = useState('#ff0000');
  const [mappingMode, setMappingMode] = useState(false);
  const [isSolving, setIsSolving] = useState(false);
  const [isSolved, setIsSolved] = useState(false);
  const [time, setTime] = useState(0);
  const [moveList, setMoveList] = useState([]);
  const [currentMoveIndex, setCurrentMoveIndex] = useState(-1);
  const [errorStatus, setErrorStatus] = useState({ show: false, message: "" });
  const [isMobile, setIsMobile] = useState(typeof window !== 'undefined' ? window.innerWidth < 768 : false);

  const mainGroupRef = useRef();
  const cubeletRefs = useRef([]);
  const cameraRef = useRef();
  const timerRef = useRef(null);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth < 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const defaultState = {
    u: Array(9).fill('#ffffff'), d: Array(9).fill('#ffff00'),
    f: Array(9).fill('#ff0000'), b: Array(9).fill('#ff8800'),
    l: Array(9).fill('#00ff00'), r: Array(9).fill('#0000ff'),
  };
  const [cubeState, setCubeState] = useState(defaultState);

  const nodes = useMemo(() => {
    const res = [];
    for (let x = -1; x <= 1; x++)
      for (let y = -1; y <= 1; y++)
        for (let z = -1; z <= 1; z++) res.push([x, y, z]);
    return res;
  }, []);

  useEffect(() => {
    if (isSolving && !isSolved) timerRef.current = setInterval(() => setTime((t) => t + 0.1), 100);
    else clearInterval(timerRef.current);
    return () => clearInterval(timerRef.current);
  }, [isSolving, isSolved]);

  const handleReset = () => {
    cubeletRefs.current.forEach((ref, i) => {
      if (ref) { ref.rotation.set(0, 0, 0); const pos = nodes[i]; ref.position.set(pos[0], pos[1], pos[2]); }
    });
    setCubeState(defaultState);
    setMappingMode(false);
    setIsSolved(false);
    setIsSolving(false);
    setErrorStatus({ show: false, message: "" });
    setTime(0);
    setMoveList([]);
    setCurrentMoveIndex(-1);
    gsap.to(cameraRef.current.position, { x: isMobile ? 8 : 6, y: 5, z: isMobile ? 8 : 6, duration: 1.5, ease: "power3.inOut" });
  };

  const animateMove = (axis, layer, direction, speed = 0.4) => {
    return new Promise((resolve) => {
      const pivot = new THREE.Group();
      mainGroupRef.current.add(pivot);
      const targets = cubeletRefs.current.filter(c => {
        const pos = new THREE.Vector3();
        c.getWorldPosition(pos);
        return Math.round(pos[axis]) === layer;
      });
      targets.forEach(c => pivot.attach(c));
      gsap.to(pivot.rotation, {
        [axis]: (Math.PI / 2) * direction,
        duration: speed, ease: "power2.inOut",
        onComplete: () => {
          targets.forEach(c => mainGroupRef.current.attach(c));
          mainGroupRef.current.remove(pivot);
          resolve();
        }
      });
    });
  };

  const startSolving = async () => {
    if (isSolving) return;
    const counts = {};
    const allColors = Object.values(cubeState).flat();
    allColors.forEach(c => counts[c] = (counts[c] || 0) + 1);
    const invalid = Object.keys(counts).filter(c => counts[c] !== 9);
    
    if (invalid.length > 0) {
      setErrorStatus({ show: true, message: "COUNT ERROR: Every color needs exactly 9 stickers. Check all sides." });
      return;
    }

    setIsSolving(true);
    gsap.to(cameraRef.current.position, { x: 5, y: 8, z: 5, duration: 1.2, ease: "expo.inOut" });

    const colorToFace = { '#ffffff': 'U', '#ffff00': 'D', '#ff0000': 'F', '#ff8800': 'B', '#00ff00': 'L', '#0000ff': 'R' };
    let cubeStr = "";
    ['u', 'r', 'f', 'd', 'l', 'b'].forEach(f => {
      cubeState[f].forEach(c => cubeStr += colorToFace[c]);
    });

    try {
      const cube = Cube.fromString(cubeStr);
      const solution = cube.solve();
      if (!solution) throw new Error();
      const rawMoves = solution.split(" ");
      setMoveList(rawMoves);

      const moveMap = {
        'U': { ax: 'y', lay: 1, dir: -1 }, 'D': { ax: 'y', lay: -1, dir: 1 },
        'F': { ax: 'z', lay: 1, dir: -1 }, 'B': { ax: 'z', lay: -1, dir: 1 },
        'R': { ax: 'x', lay: 1, dir: -1 }, 'L': { ax: 'x', lay: -1, dir: 1 }
      };

      for (let i = 0; i < rawMoves.length; i++) {
        const move = rawMoves[i];
        if (!move) continue;
        setCurrentMoveIndex(i);
        const face = move[0], mod = move[1] || '';
        let { ax, lay, dir } = moveMap[face];
        let count = mod === '2' ? 2 : 1;
        if (mod === "'") dir *= -1;
        for (let j = 0; j < count; j++) await animateMove(ax, lay, dir, 0.3);
      }
      setIsSolved(true);
    } catch (e) {
      setErrorStatus({ show: true, message: "IMPOSSIBLE CUBE: The mapped colors cannot exist on a real cube. Check for flipped pieces." });
      setIsSolving(false);
    }
  };

  return (
    <div style={{ width: '100vw', height: '100vh', background: '#050505', position: 'relative', overflow: 'hidden', color: 'white' }}>
      
      {errorStatus.show && <ErrorModal message={errorStatus.message} onRestart={handleReset} />}

      {/* HEADER */}
      <div style={{
        position: 'absolute', top: '20px', left: '20px', zIndex: 110,
        fontFamily: '"Arial Black", sans-serif', fontSize: 'clamp(18px, 4vw, 28px)',
        fontWeight: '900', fontStyle: 'italic', color: 'white',
        WebkitTextStroke: '1px white',
        textShadow: '2px 2px 0px #ff0000, 4px 4px 0px #000',
      }}>
        CUBE SOLVER
      </div>

      <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', fontSize: '20vw', fontWeight: '900', color: '#0d0d0d', zIndex: 0, pointerEvents: 'none', opacity: 0.5 }}>
        {isSolved ? "DONE" : "CUBE"}
      </div>

      {/* PALETTE */}
      {mappingMode && !isSolving && !isSolved && (
        <div style={{ 
          position: 'absolute', 
          top: isMobile ? 'auto' : '90px', 
          bottom: isMobile ? '120px' : 'auto',
          left: isMobile ? '50%' : '20px', 
          transform: isMobile ? 'translateX(-50%)' : 'none',
          zIndex: 100, 
          display: 'flex', 
          flexDirection: isMobile ? 'row' : 'column', 
          gap: '10px', 
          background: 'rgba(20,20,20,0.95)', padding: '12px', 
          borderRadius: '15px', border: '1px solid rgba(255,255,255,0.1)'
        }}>
          {['#ffffff', '#ffff00', '#ff0000', '#ff8800', '#0000ff', '#00ff00'].map(c => (
            <div key={c} onClick={() => setActiveColor(c)} 
              style={{ 
                width: isMobile ? '30px' : '35px', height: isMobile ? '30px' : '35px', background: c, borderRadius: '6px', cursor: 'pointer', 
                border: activeColor === c ? '2px solid white' : '1px solid rgba(0,0,0,0.2)',
                transform: activeColor === c ? 'scale(1.1)' : 'scale(1)', transition: '0.2s'
              }} 
            />
          ))}
        </div>
      )}

      {/* MOVE FEED WITH BASE RULE CONDITION */}
      {moveList.length > 0 && (
        <div style={{
          position: 'absolute', 
          right: isMobile ? '10px' : '20px', 
          top: isMobile ? '20px' : '50%',
          transform: isMobile ? 'none' : 'translateY(-50%)',
          width: isMobile ? '90px' : '160px', 
          maxHeight: isMobile ? '180px' : '80vh', 
          zIndex: 10, overflowY: 'auto',
          background: 'rgba(255,255,255,0.03)', border: '1px solid rgba(255,255,255,0.1)',
          borderRadius: '12px', backdropFilter: 'blur(15px)', padding: '15px',
          scrollbarWidth: 'none'
        }}>
          {/* THE HOME BASE RULE BLOCK */}
          <div style={{ paddingBottom: '10px', borderBottom: '1px solid rgba(255,255,255,0.1)', marginBottom: '10px', textAlign: 'center' }}>
            <span style={{ fontSize: '9px', color: '#ff4500', fontWeight: 'bold', letterSpacing: '1px' }}>HOME POSITION</span>
            <div style={{ fontSize: isMobile ? '8px' : '11px', marginTop: '5px', lineHeight: '1.4', opacity: 0.9 }}>
              FRONT: <span style={{ color: '#ff0000' }}>RED</span><br/>TOP: <span style={{ color: '#ffffff' }}>WHITE</span><br/>RIGHT: <span style={{ color: '#0000ff' }}>BLUE</span>
            </div>
          </div>
          
          <span style={{ fontSize: '9px', opacity: 0.5, display: 'block', textAlign: 'center', marginBottom: '5px' }}>ALGORITHM</span>
          {moveList.map((move, idx) => (
            <div key={idx} style={{ 
              fontSize: isMobile ? '1.1rem' : '1.4rem', 
              fontWeight: '900', 
              textAlign: 'center', 
              color: currentMoveIndex === idx ? '#ff4500' : 'rgba(255,255,255,0.1)',
              transition: '0.3s ease'
            }}>{move}</div>
          ))}
        </div>
      )}

      {/* TIMER */}
      {(isSolving || isSolved) && (
        <div style={{ position: 'absolute', top: isMobile ? '70px' : '50px', width: '100%', textAlign: 'center', zIndex: 10, color: '#ff4500', fontSize: 'clamp(1.5rem, 6vw, 3rem)', fontWeight: '900' }}>
          {time.toFixed(1)}s
        </div>
      )}

      {/* 3D CANVAS */}
      <div style={{ position: 'absolute', top: 0, left: 0, width: '100%', height: '100%', zIndex: 1 }}>
        <Canvas shadows>
          <PerspectiveCamera ref={cameraRef} makeDefault position={[isMobile ? 9 : 6, 5, isMobile ? 9 : 6]} fov={isMobile ? 40 : 30} />
          <ambientLight intensity={0.6} />
          <Environment preset="city" />
          <group ref={mainGroupRef}>
            {nodes.map((pos, i) => (
              <Cubelet 
                key={i} 
                innerRef={el => cubeletRefs.current[i] = el} 
                position={pos} 
                cubeState={cubeState} 
                setCubeState={setCubeState} 
                activeColor={activeColor}
                mappingMode={mappingMode}
              />
            ))}
          </group>
          <OrbitControls enableZoom={false} enableDamping />
          <ContactShadows position={[0, -2.5, 0]} opacity={0.5} scale={10} blur={2} />
        </Canvas>
      </div>

      <div style={{ position: 'absolute', bottom: '5%', width: '100%', textAlign: 'center', zIndex: 2, display: 'flex', justifyContent: 'center', gap: '15px', padding: '0 10px' }}>
        {!mappingMode && <button onClick={() => setMappingMode(true)} style={btnStyle(isMobile, '#ff4500', '#fff')}>START</button>}
        {mappingMode && !isSolved && <button disabled={isSolving} onClick={startSolving} style={btnStyle(isMobile, isSolving ? '#333' : '#00ff00', '#000')}>{isSolving ? '...' : 'SOLVE'}</button>}
        {isSolved && <button onClick={handleReset} style={btnStyle(isMobile, '#fff', '#000')}>NEW</button>}
      </div>
    </div>
  );
}

const btnStyle = (isMobile, bg, col) => ({
  padding: isMobile ? '12px 30px' : '16px 48px', 
  background: bg, color: col, border: 'none', 
  fontWeight: '900', cursor: 'pointer', 
  fontSize: isMobile ? '14px' : '16px',
  letterSpacing: '2px', borderRadius: '5px', transition: '0.3s ease'
});