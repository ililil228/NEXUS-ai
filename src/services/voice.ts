import { nexusApi } from "./nexus";
import type { Character, TtsConfig } from "../types";

let currentAudio: HTMLAudioElement | null = null;
let stopCurrent: (() => void) | null = null;
let speechGeneration = 0;

export function stopSpeaking(): void {
  speechGeneration += 1;
  if (typeof window !== "undefined" && "speechSynthesis" in window) {
    window.speechSynthesis.cancel();
  }
  const stop = stopCurrent;
  stopCurrent = null;
  stop?.();
  if (currentAudio) {
    currentAudio.pause();
    currentAudio.src = "";
    currentAudio = null;
  }
}

export function listSystemVoices(): Promise<SpeechSynthesisVoice[]> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      resolve([]);
      return;
    }
    const existing = window.speechSynthesis.getVoices();
    if (existing.length > 0) {
      resolve(existing);
      return;
    }
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      window.speechSynthesis.removeEventListener("voiceschanged", finish);
      resolve(window.speechSynthesis.getVoices());
    };
    window.speechSynthesis.addEventListener("voiceschanged", finish);
    window.setTimeout(finish, 1200);
  });
}

async function speakSystem(
  text: string,
  voiceName: string,
  speed: number,
  volume: number,
  language: string,
  isCurrent: () => boolean,
): Promise<void> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) {
    throw new Error("Системный синтез речи недоступен в этом WebView.");
  }
  const voices = await listSystemVoices();
  if (!isCurrent()) return;
  const utterance = new SpeechSynthesisUtterance(text);
  const voice =
    voices.find((item) => item.name === voiceName) ??
    voices.find((item) => item.lang.toLowerCase().startsWith(language.toLowerCase().slice(0, 2))) ??
    null;
  if (voice) utterance.voice = voice;
  utterance.lang = voice?.lang || language || "ru-RU";
  utterance.rate = Math.min(2, Math.max(0.5, speed || 1));
  utterance.volume = Math.min(1, Math.max(0, volume));
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      stopCurrent = null;
      if (error) reject(error);
      else resolve();
    };
    stopCurrent = () => finish();
    utterance.onend = () => finish();
    utterance.onerror = (event) => {
      if (event.error === "interrupted" || event.error === "canceled") {
        finish();
      } else {
        finish(new Error(`Системный TTS: ${event.error}`));
      }
    };
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(utterance);
  });
}

export async function speakText(
  text: string,
  tts: TtsConfig,
  character?: Character,
): Promise<void> {
  const clean = text.trim();
  if (!clean) return;
  const provider = (character?.ttsProvider || tts.provider) as TtsConfig["provider"];
  const voice = character?.ttsVoice || tts.voice;
  const speed = character?.ttsSpeed || tts.speed;
  const volume = character?.ttsVolume ?? tts.volume;
  stopSpeaking();
  const generation = speechGeneration;
  if (provider === "system") {
    await speakSystem(
      clean,
      voice,
      speed,
      volume,
      tts.language,
      () => generation === speechGeneration,
    );
    return;
  }
  const config: TtsConfig = {
    ...tts,
    provider,
    voice,
    speed,
    volume,
  };
  const audio = await nexusApi.ttsSynthesize(config, clean);
  if (generation !== speechGeneration) return;
  if (!audio.base64) throw new Error("TTS вернул пустой звук.");
  const element = new Audio(`data:${audio.mime};base64,${audio.base64}`);
  element.volume = Math.min(1, Math.max(0, volume));
  currentAudio = element;
  await new Promise<void>((resolve, reject) => {
    let settled = false;
    const finish = (error?: Error) => {
      if (settled) return;
      settled = true;
      stopCurrent = null;
      if (currentAudio === element) currentAudio = null;
      if (error) reject(error);
      else resolve();
    };
    stopCurrent = () => finish();
    element.onended = () => finish();
    element.onerror = () => finish(new Error("Не удалось воспроизвести TTS-аудио."));
    void element.play().catch((error) => finish(error instanceof Error ? error : new Error("Не удалось воспроизвести TTS-аудио.")));
  });
}
