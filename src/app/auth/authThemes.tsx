import * as React from 'react';
import type { LoginDesignVariant } from './types';

export type AuthThemeConfig = {
  containerBg: string;
  cardBg: string;
  formArea: string;
  bannerArea: string;
  input: string;
  button: string;
  textTitle: string;
  textDesc: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  accentRing: string;
  label: string;
  bannerDecor: React.ReactNode;
};

export function getAuthThemesConfig(): Record<LoginDesignVariant, AuthThemeConfig> {
  return {
    warm: {
      containerBg: "min-h-screen bg-gradient-to-br from-[#12110f] via-[#24211c] to-[#0c0b0a] flex items-center justify-center p-3 md:p-6 font-serif relative overflow-hidden",
      cardBg: "w-full max-w-5xl max-h-[min(655px,95vh)] bg-white/95 rounded-[38px] shadow-[0_50px_100px_-20px_rgba(0,0,0,0.6)] overflow-hidden border border-amber-500/10 flex flex-col md:flex-row relative z-10 transition-all duration-500 backdrop-blur-sm",
      formArea: "w-full md:w-1/2 p-5 md:p-8 flex flex-col justify-center bg-white overflow-y-auto max-h-full",
      bannerArea: "hidden md:flex w-1/2 p-6 flex-col justify-between bg-gradient-to-br from-[#302518] via-[#1f170f] to-[#100b07] text-[#f4ead5] relative overflow-hidden",
      input: "w-full px-4 py-2.5 bg-[#faf9f6] border border-dashed border-[#ddd9cd] rounded-xl focus:bg-white focus:border-amber-600 transition-all text-right font-medium text-slate-800 shadow-inner focus:ring-4 focus:ring-amber-500/10 outline-none text-sm placeholder:text-slate-400",
      button: "w-full py-3 px-5 bg-gradient-to-r from-amber-600 to-amber-700 text-white rounded-xl font-black text-sm hover:from-amber-700 hover:to-amber-800 shadow-lg shadow-amber-900/30 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2",
      textTitle: "text-slate-900 font-serif",
      textDesc: "text-slate-500 font-sans text-xs",
      accentText: "text-amber-600",
      accentBg: "bg-amber-600",
      accentBorder: "border-amber-600",
      accentRing: "focus:ring-amber-500/25",
      label: "text-slate-700 text-xs",
      bannerDecor: (
        <div className="absolute inset-0 opacity-[0.03] pointer-events-none">
          <div className="absolute inset-0 bg-[radial-gradient(#d97706_1px,transparent_1px)] [background-size:24px_24px]" />
        </div>
      )
    },
    glass: {
      containerBg: "min-h-screen bg-gradient-to-tr from-[#020617] via-[#091122] to-[#1e1b4b] flex items-center justify-center p-3 md:p-6 font-sans relative overflow-hidden",
      cardBg: "w-full max-w-5xl max-h-[min(655px,95vh)] bg-slate-900/40 backdrop-blur-2xl rounded-[38px] shadow-[0_50px_100px_-20px_rgba(0,0,0,0.8)] overflow-hidden border border-white/10 flex flex-col md:flex-row relative z-10 transition-all duration-500",
      formArea: "w-full md:w-1/2 p-5 md:p-8 flex flex-col justify-center bg-transparent backdrop-blur-md overflow-y-auto max-h-full",
      bannerArea: "hidden md:flex w-1/2 p-6 flex-col justify-between bg-gradient-to-br from-[#0c2e35] via-[#001f24] to-[#011417] text-[#e0f2f1] relative overflow-hidden border-r border-white/5",
      input: "w-full px-4 py-2.5 bg-white/5 border border-white/10 rounded-xl focus:bg-white/10 focus:border-teal-400 focus:text-white transition-all text-right font-medium text-white shadow-inner focus:ring-4 focus:ring-teal-400/20 placeholder-white/30 outline-none text-sm",
      button: "w-full py-3 px-5 bg-gradient-to-r from-teal-500 to-emerald-600 text-white rounded-xl font-black text-sm hover:from-teal-600 hover:to-emerald-700 shadow-lg shadow-teal-500/20 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2",
      textTitle: "text-white font-sans",
      textDesc: "text-slate-300 font-sans text-xs",
      accentText: "text-teal-400",
      accentBg: "bg-teal-500",
      accentBorder: "border-teal-400",
      accentRing: "focus:ring-teal-500/25",
      label: "text-slate-350 text-xs",
      bannerDecor: (
        <>
          <div className="absolute top-[-10%] left-[-10%] w-[50%] h-[50%] bg-teal-500/15 rounded-full blur-[140px] pointer-events-none animate-pulse" />
          <div className="absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] bg-blue-500/10 rounded-full blur-[140px] pointer-events-none" />
        </>
      )
    },
    bold: {
      containerBg: "min-h-screen bg-gradient-to-br from-[#070b12] via-[#0f172a] to-[#02040a] flex items-center justify-center p-3 md:p-6 font-sans relative overflow-hidden",
      cardBg: "w-full max-w-5xl max-h-[min(655px,95vh)] bg-slate-900 rounded-[38px] shadow-[0_50px_100px_-20px_rgba(0,0,0,0.85)] overflow-hidden border border-slate-800 flex flex-col md:flex-row relative z-10 transition-all duration-500",
      formArea: "w-full md:w-1/2 p-5 md:p-8 flex flex-col justify-center bg-[#111827] overflow-y-auto max-h-full",
      bannerArea: "hidden md:flex w-1/2 p-6 flex-col justify-between bg-gradient-to-br from-[#022c22] via-[#021d17] to-[#01110c] text-emerald-100 relative overflow-hidden",
      input: "w-full px-4 py-2.5 bg-slate-800/60 border border-slate-700/80 rounded-xl focus:bg-slate-800 focus:border-emerald-500 focus:text-white transition-all text-right font-medium text-slate-200 shadow-inner focus:ring-4 focus:ring-emerald-500/20 placeholder-slate-500 outline-none text-sm",
      button: "w-full py-3 px-5 bg-emerald-500 hover:bg-emerald-600 text-slate-950 rounded-xl font-black text-sm shadow-lg shadow-emerald-500/20 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2",
      textTitle: "text-white font-sans",
      textDesc: "text-slate-400 font-sans text-xs",
      accentText: "text-emerald-400",
      accentBg: "bg-emerald-500",
      accentBorder: "border-emerald-500",
      accentRing: "focus:ring-emerald-500/25",
      label: "text-slate-350 text-xs",
      bannerDecor: (
        <div className="absolute inset-0 opacity-10 pointer-events-none">
          <div className="absolute inset-0 bg-[linear-gradient(to_right,#1f2937_1px,transparent_1px),linear-gradient(to_bottom,#1f2937_1px,transparent_1px)] [background-size:24px_24px]" />
        </div>
      )
    },
    minimal: {
      containerBg: "min-h-screen bg-[#fbfbfa] flex items-center justify-center p-3 md:p-6 font-sans selection:bg-emerald-100",
      cardBg: "w-full max-w-5xl max-h-[min(655px,95vh)] bg-white rounded-[38px] shadow-[0_24px_80px_rgba(0,0,0,0.04)] overflow-hidden border border-slate-100 flex flex-col md:flex-row relative z-10 transition-all duration-500",
      formArea: "w-full md:w-1/2 p-5 md:p-8 flex flex-col justify-center bg-white overflow-y-auto max-h-full",
      bannerArea: "hidden md:flex w-1/2 p-6 flex-col justify-between bg-[#f4f4f5] border-r border-slate-100 text-slate-700 relative overflow-hidden",
      input: "w-full px-4 py-2.5 bg-[#f8f8f8] border border-slate-200 rounded-xl focus:bg-white focus:border-slate-800 transition-all text-right font-medium text-slate-800 shadow-sm focus:ring-4 focus:ring-slate-800/10 placeholder-slate-400 outline-none text-sm",
      button: "w-full py-3 px-5 bg-slate-900 text-white rounded-xl font-bold text-sm hover:bg-slate-800 transition-all active:scale-[0.98] disabled:opacity-50 flex items-center justify-center gap-2",
      textTitle: "text-slate-900 font-sans",
      textDesc: "text-slate-500 font-sans text-xs",
      accentText: "text-slate-800",
      accentBg: "bg-slate-900",
      accentBorder: "border-slate-800",
      accentRing: "focus:ring-slate-800/25",
      label: "text-slate-650 text-xs",
      bannerDecor: null
    }
  };
}
