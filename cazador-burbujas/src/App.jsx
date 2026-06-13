import React, { useEffect, useRef, useState } from 'react';
import './App.css';

const FRUITS = [
  { emoji: '🍎', size: 30, points: 10 },
  { emoji: '🍌', size: 28, points: 15 },
  { emoji: '🍉', size: 38, points: 20 },
  { emoji: '🍓', size: 24, points: 10 },
  { emoji: '🍇', size: 32, points: 25 }
];

export default function App() {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  
  const [score, setScore] = useState(0);
  const [lives, setLives] = useState(3);
  const [timeLeft, setTimeLeft] = useState(180); 
  const [gameState, setGameState] = useState('START');
  const [camStatus, setCamStatus] = useState('Apagada');

  const gameStateRef = useRef(gameState);
  const scoreRef = useRef(score);
  const livesRef = useRef(lives);
  const itemsRef = useRef([]);
  const catchersRef = useRef([]); 

  useEffect(() => { gameStateRef.current = gameState; }, [gameState]);
  useEffect(() => { scoreRef.current = score; }, [score]);
  useEffect(() => { livesRef.current = lives; }, [lives]);

  useEffect(() => {
    if (gameState !== 'PLAYING') return;
    const timer = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          setGameState('WIN');
          clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
  }, [gameState]);

  const encenderCamaraNativa = async () => {
    try {
      setCamStatus('Iniciando...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 1280, height: 720 }
      });
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        setCamStatus('Cámara Activa');
      }
    } catch (err) {
      console.error("Error al acceder a la webcam:", err);
      setCamStatus('Error de Cámara');
    }
  };

  useEffect(() => {
    encenderCamaraNativa();

    let cameraInstance = null;
    let handsInstance = null;

    const initMediaPipe = () => {
      if (!videoRef.current || !canvasRef.current) return;

      const windowHands = window.Hands;
      const windowCamera = window.Camera;

      if (!windowHands || !windowCamera) {
        setTimeout(initMediaPipe, 300);
        return;
      }

      handsInstance = new windowHands({
        locateFile: (file) => `https://gstatic.com{file}`,
      });

      // Calibración extrema para siluetas oscuras y formas de dedos estirados
      handsInstance.setOptions({
        maxNumHands: 1,
        modelComplexity: 0, 
        minDetectionConfidence: 0.15,
        minTrackingConfidence: 0.15,
      });

      handsInstance.onResults((results) => {
        const canvas = canvasRef.current;
        if (!canvas) return;

        const currentCatchers = [];
        if (results.multiHandLandmarks) {
          for (const landmarks of results.multiHandLandmarks) {
            // Usamos únicamente el Punto 8 (Punta del dedo índice)
            const indexTip = landmarks[8];
            if (indexTip) {
              const x = (1 - indexTip.x) * canvas.width;
              const y = indexTip.y * canvas.height;
              currentCatchers.push({ x, y });
            }
          }
        }
        catchersRef.current = currentCatchers;
      });

      cameraInstance = new windowCamera(videoRef.current, {
        onFrame: async () => {
          if (videoRef.current && videoRef.current.readyState >= 2 && gameStateRef.current === 'PLAYING') {
            try {
              await handsInstance.send({ image: videoRef.current });
            } catch (e) {}
          }
        },
        width: 1280,
        height: 720,
      });
      cameraInstance.start();
    };

    initMediaPipe();

    return () => {
      if (cameraInstance) cameraInstance.stop();
      if (handsInstance) handsInstance.close();
    };
  }, []);

  // Bucle de Animación (Game Loop)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let animationFrameId;

    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    const gameLoop = () => {
      if (gameStateRef.current === 'PLAYING') {
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        // Frutas lentas
        if (Math.random() < 0.015 && itemsRef.current.length < 3) {
          const baseFruit = FRUITS[Math.floor(Math.random() * FRUITS.length)];
          itemsRef.current.push({
            id: Math.random(),
            x: Math.random() * (canvas.width - 80) + 40,
            y: -40,
            speed: Math.random() * 0.5 + 1.2, 
            ...baseFruit
          });
        }

        // Dibujar el círculo de neón SOLO donde esté detectado tu dedo índice físico
        catchersRef.current.forEach((catcher) => {
          ctx.beginPath();
          ctx.arc(catcher.x, catcher.y, 35, 0, Math.PI * 2);
          ctx.lineWidth = 5;
          ctx.strokeStyle = '#00ffcc';
          ctx.fillStyle = 'rgba(0, 255, 204, 0.3)';
          ctx.fill();
          ctx.stroke();

          ctx.beginPath();
          ctx.arc(catcher.x, catcher.y, 6, 0, Math.PI * 2);
          ctx.fillStyle = '#fff';
          ctx.fill();
        });

        // Movimiento y colisiones del dedo contra las frutas
        itemsRef.current = itemsRef.current.filter((item) => {
          item.y += item.speed;

          if (item.y > canvas.height) {
            const currentLives = livesRef.current - 1;
            setLives(currentLives);
            if (currentLives <= 0) setGameState('GAMEOVER');
            return false;
          }

          let isCaught = false;
          for (const catcher of catchersRef.current) {
            const dx = item.x - catcher.x;
            const dy = item.y - catcher.y;
            const distance = Math.sqrt(dx * dx + dy * dy);

            if (distance < 50) {
              isCaught = true;
              break;
            }
          }

          if (isCaught) {
            setScore((prev) => prev + item.points);
            return false; 
          }

          ctx.font = `${item.size}px Arial`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(item.emoji, item.x, item.y);

          return true;
        });
      }
      animationFrameId = requestAnimationFrame(gameLoop);
    };

    animationFrameId = requestAnimationFrame(gameLoop);
    return () => cancelAnimationFrame(animationFrameId);
  }, []);

  const startGame = () => {
    setScore(0);
    setLives(3);
    setTimeLeft(180);
    itemsRef.current = [];
    setGameState('PLAYING');
  };

  const formatTime = (seconds) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  return (
    <div className="game-container">
      <video ref={videoRef} autoPlay playsInline muted className="webcam-video" />
      <canvas ref={canvasRef} className="game-canvas" />

      <div className="game-hud">
        <div className="hud-stats">
          <div>❤️ Vidas: {Array(Math.max(0, lives)).fill('❤️').join('')}</div>
          <div>⏱️ Tiempo: {formatTime(timeLeft)}</div>
          <div style={{ fontSize: '14px', color: '#aaa' }}>🎥 {camStatus}</div>
        </div>
        <div className="hud-score">🍎 Puntos: {score}</div>
      </div>

      {gameState !== 'PLAYING' && (
        <div className="game-modal">
          {gameState === 'START' && (
            <>
              <h1 className="modal-title start">🧼 ¡Cazador Virtual de Frutas! 🧼</h1>
              <p className="modal-text">
                Mueve tus manos frente a la cámara. ¡Apunta con tu dedo índice para interceptar y destruir todas las frutas antes de que caigan al vacío!
              </p>
              <button onClick={startGame} className="modal-button primary">
                INICIAR JUEGO
              </button>
            </>
          )}

          {gameState === 'GAMEOVER' && (
            <>
              <h1 className="modal-title gameover">Fin del Juego</h1>
              <p className="modal-text">
                Te has quedado sin intentos.<br />Tu puntuación total: <strong style={{ color: '#00ffcc' }}>{score} puntos</strong>
              </p>
              <button onClick={startGame} className="modal-button danger">
                Volver a intentar
              </button>
            </>
          )}

          {gameState === 'WIN' && (
            <>
              <h1 className="modal-title win">🏆 ¡Felicidades Campeón! 🏆</h1>
              <p className="modal-text">
                ¡Lograste defender la pantalla con éxito!<br />Puntuación final: <strong style={{ color: '#00ffcc' }}>{score} puntos</strong>
              </p>
              <button onClick={startGame} className="modal-button primary">
                Jugar otra vez
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
