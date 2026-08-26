import * as React from 'react';
import { Toaster } from 'sonner';
import {
  Users, LogOut, Clock, Shield, ShieldCheck, ShieldAlert, Eye, EyeOff,
  Mail, Phone, ArrowLeft, Loader2, HandHeart, Target, Info, AlertCircle, PlusCircle
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { User } from '../../types';
import { BRANDING } from '../../config/branding';
import { cn } from '../../lib/utils';
import { getAuthThemesConfig } from './authThemes';
import type { AuthFlow } from './useAuthFlow';

type AuthGateScreenProps = {
  user: User | null;
  auth: AuthFlow;
};

export function AuthGateScreen({ user, auth }: AuthGateScreenProps) {
  const {
    loginDesignVariant,
    charityQuotes,
    currentQuoteIndex,
    setCurrentQuoteIndex,
    systemConfig,
    isPendingApproval,
    isRegistering,
    setIsRegistering,
    showForgotPassword,
    setShowForgotPassword,
    loginErrorMessage,
    setLoginErrorMessage,
    registerForm,
    setRegisterForm,
    registrationPrograms,
    handleRegister,
    isLoginProcessing,
    forgotPasswordEmail,
    setForgotPasswordEmail,
    handleForgotPassword,
    handleLogin,
    loginForm,
    setLoginForm,
    showPassword,
    setShowPassword,
    handleGoogleLogin,
    handleLogout,
    refreshApprovalStatus,
    checkingApproval,
  } = auth;

  const themesConfig = getAuthThemesConfig();
  const currentTheme = themesConfig[loginDesignVariant] || themesConfig.warm;

  return (
<div className={currentTheme.containerBg} dir="rtl">
        <Toaster position="top-center" richColors />
        
        {/* Floating background glowing balls for elegant visual luxury */}
        {loginDesignVariant === 'glass' && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute -top-32 -left-32 w-96 h-96 bg-teal-500/10 rounded-full blur-[140px] animate-pulse" />
            <div className="absolute top-1/2 -right-32 w-[450px] h-[450px] bg-indigo-500/10 rounded-full blur-[160px]" />
          </div>
        )}
        {loginDesignVariant === 'warm' && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute -top-32 -left-32 w-96 h-96 bg-amber-500/[0.04] rounded-full blur-[120px]" />
            <div className="absolute bottom-1/4 -right-16 w-80 h-80 bg-yellow-600/[0.03] rounded-full blur-[100px]" />
          </div>
        )}
        {loginDesignVariant === 'bold' && (
          <div className="absolute inset-0 overflow-hidden pointer-events-none">
            <div className="absolute top-1/4 -left-32 w-[500px] h-[550px] bg-emerald-500/[0.03] rounded-full blur-[200px]" />
          </div>
        )}
        <motion.div 
          initial={{ opacity: 0, scale: 0.98, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className={currentTheme.cardBg}
        >
          {/* Majestic Interactive Banner (Desktop and larger) */}
          <div className={currentTheme.bannerArea}>
            {currentTheme.bannerDecor}
            
            {/* Top Area: App Identity Header */}
            <div className="relative z-10 space-y-4">
              <div className="flex items-center gap-3">
                <div className="w-16 h-16 rounded-2xl bg-white/10 blur-0 backdrop-blur-md flex items-center justify-center border border-white/20 shadow-inner group overflow-hidden">
                  <img src={BRANDING.logos.icon} alt={`شعار ${BRANDING.organizationNameAr}`} className="w-14 h-14 object-contain drop-shadow-lg transition-transform duration-300 group-hover:scale-105" />
                </div>
                <div>
                  <h3 className="text-lg font-black tracking-wide font-sans">{BRANDING.organizationNameAr}</h3>
                  <p className="text-[10px] opacity-70 tracking-widest font-sans">{BRANDING.subtitleAr}</p>
                </div>
              </div>
              
              <h1 className="text-3xl md:text-4xl font-black mt-8 leading-tight font-sans drop-shadow-sm">
                {BRANDING.organizationNameAr}
              </h1>
              
              <p className="text-sm opacity-80 leading-relaxed font-sans max-w-sm">
                {BRANDING.subtitleAr}
              </p>
            </div>
            {/* Middle Area: Interactive Devotional quotes with crossfading effect */}
            <div className="relative z-10 my-10 bg-white/[0.03] backdrop-blur-md p-6 rounded-3xl border border-white/5 shadow-md">
              <AnimatePresence mode="wait">
                <motion.div
                  key={currentQuoteIndex}
                  initial={{ opacity: 0, x: 20 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -20 }}
                  transition={{ duration: 0.5 }}
                  className="space-y-4"
                >
                  <p className="text-lg md:text-xl font-medium leading-relaxed font-serif text-amber-200/95 dark:text-emerald-300">
                    " {charityQuotes[currentQuoteIndex].text} "
                  </p>
                  <div className="flex items-center justify-between border-t border-white/10 pt-4 mt-6">
                    <span className="text-xs opacity-60 font-mono">
                      {charityQuotes[currentQuoteIndex].source}
                    </span>
                    <span className="text-[10px] bg-white/10 px-3 py-1 rounded-full font-sans font-bold">
                      {charityQuotes[currentQuoteIndex].context}
                    </span>
                  </div>
                </motion.div>
              </AnimatePresence>
              {/* Indicator dots for the quote rotation */}
              <div className="flex items-center gap-1.5 mt-4 justify-center">
                {charityQuotes.map((_, idx) => (
                  <button
                    key={idx}
                    onClick={() => setCurrentQuoteIndex(idx)}
                    className={cn(
                      "h-1.5 rounded-full transition-all duration-300",
                      idx === currentQuoteIndex ? "w-5 bg-amber-400 dark:bg-emerald-400" : "w-1.5 bg-white/25"
                    )}
                  />
                ))}
              </div>
            </div>
            {/* Bottom Area: Live statistics metrics */}
            <div className="relative z-10 grid grid-cols-3 gap-4 border-t border-white/10 pt-6">
              <div className="text-center group">
                <div className="w-8 h-8 mx-auto rounded-lg bg-white/5 flex items-center justify-center text-amber-300">
                  <HandHeart className="w-4 h-4" />
                </div>
                <p className="text-[9px] opacity-60 mt-2 font-sans font-bold">رعاية شاملة</p>
                <p className="text-[11px] font-black mt-0.5 font-sans">الأسر المتعففة</p>
              </div>
              <div className="text-center group">
                <div className="w-8 h-8 mx-auto rounded-lg bg-white/5 flex items-center justify-center text-teal-300">
                  <ShieldCheck className="w-4 h-4" />
                </div>
                <p className="text-[9px] opacity-60 mt-2 font-sans font-bold">أمان متين</p>
                <p className="text-[11px] font-black mt-0.5 font-sans">حماية وعزل كامل</p>
              </div>
              <div className="text-center group">
                <div className="w-8 h-8 mx-auto rounded-lg bg-white/5 flex items-center justify-center text-indigo-300">
                  <Target className="w-4 h-4" />
                </div>
                <p className="text-[9px] opacity-60 mt-2 font-sans font-bold">حوكمة آمنة</p>
                <p className="text-[11px] font-black mt-0.5 font-sans">تدقيق واستحقاق</p>
              </div>
            </div>
          </div>
          {/* Form Interactive Area */}
          <div className={currentTheme.formArea}>
            
            <AnimatePresence mode="wait">
              {systemConfig?.isLocked && user?.role !== 'Admin' && user ? (
                <motion.div 
                  key="system-locked"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="text-center py-4"
                >
                  <div className="w-20 h-20 bg-red-100 text-red-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <ShieldAlert className="w-10 h-10 animate-bounce" />
                  </div>
                  <h2 className="text-2xl font-black text-slate-900 dark:text-white mb-2 font-sans">النظام مغلق مؤقتاً</h2>
                  <p className="text-slate-500 dark:text-slate-400 mb-6 leading-relaxed font-bold font-sans">
                    {systemConfig.lockedMessage}
                  </p>
                  <div className="p-4 bg-amber-50 dark:bg-slate-800 rounded-2xl flex items-center gap-3 mb-8 border border-amber-100 dark:border-slate-700">
                    <Clock className="w-5 h-5 text-amber-600 shrink-0" />
                    <p className="text-xs text-amber-800 dark:text-amber-200 text-right font-bold leading-relaxed font-sans">
                      يتم حالياً إجراء صيانة للنظام. سيتم إعادة تفعيله قريباً بمجرد الانتهاء.
                    </p>
                  </div>
                  <button 
                    onClick={handleLogout}
                    className="w-full py-4 bg-slate-900 text-white rounded-2xl font-bold hover:bg-slate-800 transition-all shadow-lg flex items-center justify-center gap-2 font-sans"
                  >
                    <LogOut className="w-5 h-5" />
                    تسجيل الخروج
                  </button>
                </motion.div>
              ) : isPendingApproval ? (
                <motion.div 
                  key="pending"
                  initial={{ opacity: 0, scale: 0.95 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.95 }}
                  className="text-center py-4"
                >
                  <div className="w-16 h-16 bg-amber-100 text-amber-600 rounded-full flex items-center justify-center mx-auto mb-6">
                    <Clock className="w-8 h-8 animate-pulse" />
                  </div>
                  <h2 className="text-xl font-bold text-slate-900 dark:text-white mb-2 font-sans">طلبك قيد المراجعة</h2>
                  <p className="text-slate-500 dark:text-slate-400 mb-4 leading-relaxed font-sans">أهلاً بك يا <b>{user?.name}</b>. يتم الآن مراجعة حسابك من قبل مدير النظام. ستتمكن من الدخول فور الموافقة على طلبك.</p>
                  <div className="p-4 bg-slate-50 dark:bg-slate-800 rounded-2xl flex items-center gap-3 mb-8">
                    <Info className="w-5 h-5 text-emerald-600 shrink-0" />
                    <p className="text-xs text-slate-500 dark:text-slate-400 text-right font-medium leading-relaxed font-sans">
                      بمجرد الموافقة، ستظهر لك لوحة التحكم تلقائياً. يمكنك تسجيل الخروج والعودة لاحقاً.
                    </p>
                  </div>
                  {/* The live listener does clear this screen on its own, but it
                      was measured at around a minute — long enough that someone
                      just told they were approved assumes it is broken. */}
                  <button
                    onClick={() => { void refreshApprovalStatus(); }}
                    disabled={checkingApproval}
                    className="w-full py-4 mb-3 bg-emerald-600 text-white rounded-2xl font-bold hover:bg-emerald-700 disabled:opacity-60 disabled:cursor-not-allowed transition-all shadow-lg font-sans"
                  >
                    {checkingApproval ? 'جاري التحقق...' : 'تحقق من حالة الحساب الآن'}
                  </button>
                  <button
                    onClick={handleLogout}
                    className="w-full py-4 bg-slate-900 text-white rounded-2xl font-bold hover:bg-slate-800 transition-all shadow-lg font-sans"
                  >
                    تسجيل الخروج والعودة لاحقاً
                  </button>
                </motion.div>
              ) : (
                <motion.div 
                  key="login-form"
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  className="space-y-4"
                >
                  {/* Form Upper Branding */}
                  <div className="flex flex-col items-center text-center mb-4">
                    <div className="mx-auto w-24 h-24 rounded-2xl bg-white dark:bg-white/95 items-center justify-center mb-3 border border-[#eeeae0] dark:border-white/10 shadow-sm overflow-hidden flex">
                      <img src={BRANDING.logos.login} alt={`شعار ${BRANDING.organizationNameAr}`} className="w-full h-full object-contain" />
                    </div>
                    <p className="text-sm font-black text-[#0F6A35] dark:text-emerald-300 leading-tight">{BRANDING.organizationNameAr}</p>
                    <p className="text-[11px] font-bold text-[#C9A227] mb-3">{BRANDING.subtitleAr}</p>
                    <h2 className={cn("text-xl md:text-2xl font-black mb-1", currentTheme.textTitle)}>
                      {isRegistering 
                        ? "تقديم طلب انضمام جديد" 
                        : showForgotPassword 
                        ? "استعادة كلمة المرور" 
                        : "تسجيل الدخول للنظام"}
                    </h2>
                    <p className={cn("text-xs font-semibold", currentTheme.textDesc)}>
                      {isRegistering 
                        ? "يرجى تعبئة الحقول لإرسال طلب الانضمام لمدير النظام للمراجعة والاعتماد" 
                        : showForgotPassword 
                        ? "أدخل بريدك الإلكتروني وسيتم إرسال رابط الأمان" 
                        : "يرجى إدخال بيانات حسابك المعتمد للدخول في لوحة الخدمات"}
                    </p>
                  </div>
                  <AnimatePresence>
                    {loginErrorMessage && (
                      <motion.div 
                        initial={{ opacity: 0, scale: 0.95 }}
                        animate={{ opacity: 1, scale: 1 }}
                        exit={{ opacity: 0, scale: 0.95 }}
                        className="p-3.5 bg-red-500/10 border border-red-500/20 text-white rounded-xl text-xs font-bold flex items-start gap-2.5 shadow-inner mb-4"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-white" />
                        <p className="leading-relaxed font-sans">{loginErrorMessage}</p>
                      </motion.div>
                    )}
                  </AnimatePresence>
                  {isRegistering ? (
                    <form onSubmit={handleRegister} className="space-y-3">
                      {/* Grid for Name and Username */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className={cn("text-[11px] font-black mr-1 flex items-center gap-1 font-sans", currentTheme.label)}>
                            <Users className={cn("w-3.5 h-3.5", currentTheme.accentText)} />
                            الاسم الكامل
                          </label>
                          <input 
                            type="text" 
                            className={currentTheme.input}
                            placeholder="الاسم الثلاثي أو الثنائي"
                            value={registerForm.fullName}
                            onChange={(e) => setRegisterForm({...registerForm, fullName: e.target.value})}
                            required
                          />
                        </div>
                        <div className="space-y-1">
                          <label className={cn("text-[11px] font-black mr-1 flex items-center gap-1 font-sans", currentTheme.label)}>
                            <Users className={cn("w-3.5 h-3.5", currentTheme.accentText)} />
                            اسم المستخدم الجديد
                          </label>
                          <input 
                            type="text" 
                            className={currentTheme.input}
                            placeholder="مثال: ali_ahmad"
                            value={registerForm.username}
                            onChange={(e) => setRegisterForm({...registerForm, username: e.target.value})}
                            required
                          />
                        </div>
                      </div>
                      {/* Grid for Email and Phone */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="space-y-1">
                          <label className={cn("text-[11px] font-black mr-1 flex items-center gap-1 font-sans", currentTheme.label)}>
                            <Mail className={cn("w-3.5 h-3.5", currentTheme.accentText)} />
                            البريد الإلكتروني
                          </label>
                          <input 
                            type="email" 
                            className={currentTheme.input}
                            placeholder="user@example.com"
                            value={registerForm.email}
                            onChange={(e) => setRegisterForm({...registerForm, email: e.target.value})}
                            required
                          />
                        </div>
                        <div className="space-y-1">
                          <label className={cn("text-[11px] font-black mr-1 flex items-center gap-1 font-sans", currentTheme.label)}>
                            <Phone className={cn("w-3.5 h-3.5", currentTheme.accentText)} />
                            رقم الجوال
                          </label>
                          <input 
                            type="tel" 
                            className={currentTheme.input}
                            placeholder="05xxxxxxxx"
                            value={registerForm.phone}
                            onChange={(e) => setRegisterForm({...registerForm, phone: e.target.value})}
                            required
                          />
                        </div>
                      </div>
                      {/* Organization/Program Selection Dropdown */}
                      <div className="space-y-1">
                        <label className={cn("text-[11px] font-black mr-1 flex items-center gap-1 font-sans", currentTheme.label)}>
                          <PlusCircle className={cn("w-3.5 h-3.5", currentTheme.accentText)} />
                          البرنامج المطلوب الانضمام للعمل لديه
                        </label>
                        <div className="relative">
                          <select
                            className={cn(currentTheme.input, "w-full appearance-none pr-4 pl-10 text-right")}
                            value={registerForm.organizationId}
                            onChange={(e) => setRegisterForm({...registerForm, organizationId: e.target.value})}
                            required
                          >
                            {registrationPrograms.map(org => (
                              <option 
                                key={org.organizationId} 
                                value={org.organizationId} 
                                className="bg-slate-900 text-white dark:bg-slate-900 dark:text-white"
                              >
                                {org.organizationName}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                      {/* Password Input on its own row */}
                      <div className="space-y-1">
                        <label className={cn("text-[11px] font-black flex items-center gap-1.5 font-sans", currentTheme.label)}>
                          <Shield className={cn("w-3.5 h-3.5", currentTheme.accentText)} />
                          كلمة المرور
                        </label>
                        <div className="relative group">
                          <span className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                            <Shield className="w-4 h-4 text-slate-400" />
                          </span>
                          <input 
                            type={showPassword ? "text" : "password"} 
                            className={cn(currentTheme.input, "pr-11 pl-11 w-full")}
                            placeholder="•••••••• (لا تقل عن 6 أحرف)"
                            value={registerForm.password}
                            onChange={(e) => setRegisterForm({...registerForm, password: e.target.value})}
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 transition-colors"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>
                      {/* Register Button with loading state */}
                      <button 
                        type="submit"
                        disabled={isLoginProcessing}
                        className={cn(currentTheme.button, "mt-3")}
                      >
                        {isLoginProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        <span className="font-sans font-bold">{isLoginProcessing ? 'جاري إرسال طلب الانضمام...' : 'تقديم طلب الانضمام للنظام'}</span>
                      </button>
                      <button 
                        type="button"
                        onClick={() => {
                          setIsRegistering(false);
                          setLoginErrorMessage('');
                        }}
                        className="w-full py-2 text-slate-400 font-bold hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 text-xs flex items-center justify-center gap-1.5 transition-colors font-sans"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>من مستخدمي النظام؟ تسجيل الدخول الآن</span>
                      </button>
                    </form>
                  ) : showForgotPassword ? (
                    <form onSubmit={handleForgotPassword} className="space-y-4">
                      <div className="space-y-1.5">
                        <label className={cn("text-[11px] font-black mr-1 flex items-center gap-1.5 font-sans", currentTheme.label)}>
                          <Mail className={cn("w-4 h-4", currentTheme.accentText)} />
                          البريد الإلكتروني للوجين
                        </label>
                        <div className="relative group">
                          <input 
                            type="email" 
                            className={currentTheme.input}
                            placeholder="username@example.com"
                            value={forgotPasswordEmail}
                            onChange={(e) => setForgotPasswordEmail(e.target.value)}
                            required
                            autoFocus
                          />
                        </div>
                      </div>
                      <button 
                        type="submit"
                        disabled={isLoginProcessing}
                        className={currentTheme.button}
                      >
                        {isLoginProcessing ? <Loader2 className="w-4 h-4 animate-spin" /> : null}
                        <span>{isLoginProcessing ? 'جاري الإرسال للتأكيد...' : 'إرسال رابط استعادة الأمان'}</span>
                      </button>
                      <button 
                        type="button"
                        onClick={() => {
                          setShowForgotPassword(false);
                          setLoginErrorMessage('');
                        }}
                        className="w-full py-2 text-slate-400 font-bold hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 text-xs flex items-center justify-center gap-1.5 transition-colors font-sans"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                        <span>العودة لشاشة الدخول الرئيسية</span>
                      </button>
                    </form>
                  ) : (
                    <React.Fragment>
                      <form onSubmit={handleLogin} className="space-y-4">
                        
                        {/* Username Input Field */}
                        <div className="space-y-1.5">
                          <label className={cn("text-[11px] font-black mr-1 flex items-center gap-1.5 font-sans", currentTheme.label)}>
                            <Users className={cn("w-4 h-4", currentTheme.accentText)} />
                            اسم المستخدم أو البريد
                          </label>
                          <div className="relative group">
                            <span className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                              <span className="text-slate-400 dark:text-slate-500">@</span>
                            </span>
                            <input 
                              type="text" 
                              className={cn(currentTheme.input, "pr-11 w-full")}
                              placeholder="أدخل بريدك أو اسم المستخدم"
                              value={loginForm.username}
                              onChange={(e) => setLoginForm({...loginForm, username: e.target.value})}
                              required
                            />
                          </div>
                        </div>
                        {/* Password Input Field */}
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between px-1">
                            <label className={cn("text-[11px] font-black flex items-center gap-1.5 font-sans", currentTheme.label)}>
                              <Shield className={cn("w-4 h-4", currentTheme.accentText)} />
                              كلمة المرور
                            </label>
                            <button 
                              type="button" 
                              onClick={() => {
                                setShowForgotPassword(true);
                                setForgotPasswordEmail(loginForm.username);
                                setLoginErrorMessage('');
                              }}
                              className={cn("text-[11px] font-bold font-sans transition-colors", currentTheme.accentText, "hover:opacity-80")}
                            >
                              هل نسيت كلمة المرور؟
                            </button>
                          </div>
                          
                          <div className="relative group">
                            <span className="absolute inset-y-0 right-0 pr-4 flex items-center pointer-events-none text-slate-400 dark:text-slate-500">
                              <Shield className="w-5 h-5 text-slate-400" />
                            </span>
                            <input 
                              type={showPassword ? "text" : "password"} 
                              className={cn(currentTheme.input, "pr-11 pl-11 w-full")}
                              placeholder="••••••••"
                              value={loginForm.password}
                              onChange={(e) => setLoginForm({...loginForm, password: e.target.value})}
                              required
                            />
                            <button
                              type="button"
                              onClick={() => setShowPassword(!showPassword)}
                              className="absolute inset-y-0 left-0 pl-4 flex items-center text-slate-400 hover:text-slate-600 dark:text-slate-500 dark:hover:text-slate-300 transition-colors"
                            >
                              {showPassword ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                            </button>
                          </div>
                        </div>
                        {/* Remember Me Toggle */}
                        <div className="flex items-center justify-between px-1 pt-0.5">
                          <label className="flex items-center gap-2 cursor-pointer group">
                            <div className="relative flex items-center">
                              <input 
                                type="checkbox" 
                                className={cn(
                                  "w-4 h-4 rounded border-slate-200 transition-all cursor-pointer",
                                  loginDesignVariant === 'warm' ? "text-amber-600 focus:ring-amber-550/20" : "text-emerald-600 focus:ring-emerald-500/20"
                                )}
                                checked={loginForm.rememberMe}
                                onChange={(e) => setLoginForm({...loginForm, rememberMe: e.target.checked})}
                              />
                            </div>
                            <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 group-hover:text-slate-700 dark:group-hover:text-slate-200 transition-colors font-sans">تذكر بقائي متصلاً</span>
                          </label>
                          <button 
                            type="button"
                            onClick={() => {
                              setIsRegistering(true);
                              setLoginErrorMessage('');
                            }}
                            className="text-[11.5px] font-black text-emerald-600 hover:text-emerald-500 dark:text-emerald-400 hover:underline transition-colors font-sans"
                          >
                            طلب انضمام كمستخدم جديد؟
                          </button>
                        </div>
                        {/* Login Button with loading state */}
                        <button 
                          type="submit"
                          disabled={isLoginProcessing}
                          className={currentTheme.button}
                        >
                          {isLoginProcessing ? <Loader2 className="w-5 h-5 animate-spin" /> : null}
                          <span className="font-sans font-bold">{isLoginProcessing ? 'جاري الاتصال والتحقق...' : 'دخول مسجل للنظام'}</span>
                        </button>
                      </form>
                      {/* Or Google Login Alternative option */}
                      <div className="relative py-2.5">
                        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-slate-100 dark:bg-slate-800" />
                        <span className="relative z-10 px-3 bg-white dark:bg-[#111827] text-[10px] font-black text-slate-450 dark:text-slate-500 uppercase tracking-widest mx-auto block w-fit font-sans">
                          أو الدخول الآمن السريع
                        </span>
                      </div>
                      <div className="grid grid-cols-1">
                        <button 
                          onClick={handleGoogleLogin}
                          className={cn(
                            "flex items-center justify-center gap-2.5 py-3 px-4 rounded-xl font-bold transition-all text-xs group font-sans border shadow-sm",
                            loginDesignVariant === 'glass' 
                              ? "bg-white/5 border-white/10 text-white hover:bg-white/10" 
                              : loginDesignVariant === 'bold'
                              ? "bg-[#1e293b] border-slate-700 text-white hover:bg-slate-800"
                              : "bg-white border-slate-100 text-slate-700 hover:bg-slate-50 dark:bg-slate-800 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-700"
                          )}
                        >
                          <img src="https://www.google.com/favicon.ico" className="w-4 h-4 group-hover:scale-110 transition-transform" alt="Google" />
                          <span>تسجيل الصلاحية بواسطة Google</span>
                        </button>
                      </div>
                    </React.Fragment>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
        <p className="absolute bottom-5 left-1/2 -translate-x-1/2 text-center text-sm font-black text-[#0F6A35] dark:text-emerald-300">
          {BRANDING.taglineAr}
        </p>
      </div>
    
  );
}
