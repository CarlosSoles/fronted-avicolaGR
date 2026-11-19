// ==============================================================================
// COMPONENTE: ROXI EXECUTIVE BRIEF & ASESORÍA IA CON AUDIO TTS (GERENCIA GENERAL)
// Archivo: fronted/src/modules/gerencia_general/components/RoxiExecutiveBrief.tsx
// ==============================================================================

import React, { useState, useRef, useEffect } from 'react';
import {
  Bot,
  Volume2,
  VolumeX,
  Play,
  Pause,
  RefreshCw,
  AlertTriangle,
  Lightbulb,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { ExecutiveBriefResponse } from '../types/gerenciaGeneral';
import { gerenciaGeneralService } from '../services/gerenciaGeneralService';

interface Props {
  initialBrief?: ExecutiveBriefResponse | null;
  startDate?: string;
  endDate?: string;
}

export const RoxiExecutiveBrief: React.FC<Props> = ({
  initialBrief,
  startDate,
  endDate,
}) => {
  const [brief, setBrief] = useState<ExecutiveBriefResponse | null>(initialBrief || null);
  const [loading, setLoading] = useState<boolean>(!initialBrief);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [loadingAudio, setLoadingAudio] = useState<boolean>(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  // Cargar brief inicial si no se proporcionó
  useEffect(() => {
    if (!brief) {
      loadBrief(false);
    }
  }, [startDate, endDate]);

  const loadBrief = async (withAudio: boolean = false) => {
    try {
      if (withAudio) setLoadingAudio(true);
      else setLoading(true);

      const res = await gerenciaGeneralService.getExecutiveBrief({
        startDate,
        endDate,
        withAudio,
      });
      setBrief(res);

      if (withAudio && res.audio_base64) {
        playBase64Audio(res.audio_base64);
      } else if (withAudio && res.speech_text) {
        playSpeechSynthesis(res.speech_text);
      }
    } catch (err) {
      console.error('Error al sincronizar briefing de ROXI con la base de datos:', err);
    } finally {
      setLoading(false);
      setLoadingAudio(false);
    }
  };

  const playSpeechSynthesis = (text: string) => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = 'es-PE';
      utterance.rate = 1.0;
      utterance.onend = () => setIsPlaying(false);
      utterance.onerror = () => setIsPlaying(false);
      window.speechSynthesis.speak(utterance);
      setIsPlaying(true);
    }
  };

  const playBase64Audio = (base64Audio: string) => {
    if (audioRef.current) {
      audioRef.current.pause();
    }
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    const audioSrc = `data:audio/mp3;base64,${base64Audio}`;
    const audio = new Audio(audioSrc);
    audioRef.current = audio;

    audio.onended = () => setIsPlaying(false);
    audio.onerror = () => setIsPlaying(false);

    audio.play().then(() => {
      setIsPlaying(true);
    }).catch((e) => {
      console.warn('Reproducción de audio bloqueada por el navegador:', e);
      if (brief?.speech_text) {
        playSpeechSynthesis(brief.speech_text);
      } else {
        setIsPlaying(false);
      }
    });
  };

  const handleToggleVoice = async () => {
    if (isPlaying) {
      if (audioRef.current) {
        audioRef.current.pause();
      }
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
      setIsPlaying(false);
      return;
    }

    if (brief?.audio_base64) {
      playBase64Audio(brief.audio_base64);
      return;
    }

    if (brief?.speech_text) {
      playSpeechSynthesis(brief.speech_text);
      return;
    }

    // Si aún no se generó el audio, solicitarlo al backend
    await loadBrief(true);
  };

  if (loading) {
    return (
      <div className="bg-gradient-to-br from-slate-900 to-indigo-950 text-white rounded-2xl p-8 border border-indigo-500/20 shadow-xl flex flex-col items-center justify-center min-h-[300px] text-center">
        <div className="relative mb-4">
          <div className="w-12 h-12 rounded-full border-4 border-indigo-400 border-t-transparent animate-spin" />
          <Bot className="w-6 h-6 text-indigo-300 absolute inset-0 m-auto" />
        </div>
        <h4 className="text-lg font-semibold text-indigo-100">ROXI está analizando los datos directivos...</h4>
        <p className="text-sm text-indigo-300 mt-1 max-w-md">
          Sintetizando balance comercial, stock biológico y recomendaciones estratégicas en tiempo real.
        </p>
      </div>
    );
  }

  if (!brief) {
    return null;
  }

  return (
    <div className="bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-6 lg:p-8 border border-indigo-500/30 shadow-xl relative overflow-hidden">
      {/* Luz ambiental de fondo */}
      <div className="absolute top-0 right-0 w-80 h-80 bg-indigo-500/10 rounded-full blur-3xl pointer-events-none" />

      {/* Cabecera del Copilot */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-indigo-500/20 pb-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-indigo-500 to-purple-600 flex items-center justify-center shadow-lg shadow-indigo-500/30 ring-2 ring-indigo-400/40">
            <Bot className="w-6 h-6 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-400">
                Copilot Directivo Inteligente
              </span>
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                <Sparkles className="w-2.5 h-2.5" /> En vivo
              </span>
            </div>
            <h3 className="text-xl font-bold text-white mt-0.5">
              ROXI Executive Briefing
            </h3>
          </div>
        </div>

        {/* Acciones de voz y actualización */}
        <div className="flex items-center gap-2">
          <button
            onClick={handleToggleVoice}
            disabled={loadingAudio}
            className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold shadow-md transition-all ${
              isPlaying
                ? 'bg-rose-600 text-white hover:bg-rose-700 ring-2 ring-rose-400'
                : 'bg-indigo-600 text-white hover:bg-indigo-500 ring-1 ring-indigo-400'
            }`}
          >
            {loadingAudio ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Generando voz...</span>
              </>
            ) : isPlaying ? (
              <>
                <Pause className="w-4 h-4" />
                <span>Pausar Locución</span>
              </>
            ) : (
              <>
                <Volume2 className="w-4 h-4" />
                <span>Escuchar con Voz ROXI</span>
              </>
            )}
          </button>

          <button
            onClick={() => loadBrief(false)}
            className="p-2 rounded-xl bg-white/10 hover:bg-white/20 text-indigo-200 hover:text-white transition-colors"
            title="Refrescar análisis directivo"
          >
            <RefreshCw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Titular Principal */}
      <div className="mt-5 p-4 rounded-xl bg-white/5 border border-indigo-400/20 backdrop-blur-sm">
        <div className="text-xs font-semibold text-indigo-300 uppercase tracking-wider">
          Dictamen Ejecutivo
        </div>
        <p className="text-base sm:text-lg font-medium text-white mt-1 leading-snug">
          "{brief.headline}"
        </p>
      </div>

      {/* Columnas: Puntos Clave, Alertas y Recomendaciones */}
      <div className="mt-6 grid grid-cols-1 md:grid-cols-3 gap-6">
        {/* 1. Puntos Clave de la Operación */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-indigo-300 text-xs font-bold uppercase tracking-wider">
            <CheckCircle2 className="w-4 h-4 text-emerald-400" />
            Puntos Clave
          </div>
          <ul className="space-y-2">
            {brief.summary_points.map((pt, idx) => (
              <li
                key={idx}
                className="text-xs sm:text-sm text-slate-200 bg-white/5 rounded-lg p-3 border border-white/5 leading-relaxed"
              >
                {pt}
              </li>
            ))}
          </ul>
        </div>

        {/* 2. Alertas Críticas */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-rose-300 text-xs font-bold uppercase tracking-wider">
            <AlertTriangle className="w-4 h-4 text-rose-400" />
            Alertas de Riesgo
          </div>
          <ul className="space-y-2">
            {brief.critical_alerts.length === 0 ? (
              <li className="text-xs text-slate-400 bg-white/5 rounded-lg p-3">
                No se detectan alertas críticas que comprometan la operación.
              </li>
            ) : (
              brief.critical_alerts.map((alert, idx) => (
                <li
                  key={idx}
                  className="text-xs sm:text-sm text-rose-100 bg-rose-950/40 rounded-lg p-3 border border-rose-500/30 leading-relaxed font-medium"
                >
                  {alert}
                </li>
              ))
            )}
          </ul>
        </div>

        {/* 3. Recomendaciones Estratégicas */}
        <div className="space-y-3">
          <div className="flex items-center gap-2 text-amber-300 text-xs font-bold uppercase tracking-wider">
            <Lightbulb className="w-4 h-4 text-amber-400" />
            Acciones Recomendadas
          </div>
          <ul className="space-y-2">
            {brief.strategic_recommendations.map((rec, idx) => (
              <li
                key={idx}
                className="text-xs sm:text-sm text-amber-100 bg-amber-950/30 rounded-lg p-3 border border-amber-500/30 leading-relaxed"
              >
                {rec}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
};
