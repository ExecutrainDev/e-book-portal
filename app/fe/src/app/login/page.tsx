"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@mis/ui/button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";
import { initializeKeycloak } from "@/lib/auth/keycloak";

const PROMO_SLIDES = [
  {
    icon: "handshake",
    colors: "secondary:#de1641",
    title: "Your Partner In Tech Excellence",
    description:
      "Elevate your workforce with industry-leading expertise, bridging the skills gap to prepare you for the future of technology.",
  },
  {
    icon: "book-open",
    colors: undefined,
    title: "Empowering Next-Gen Leaders",
    description:
      "Accelerate professional growth with cutting-edge corporate curricula designed to master emerging enterprise technologies.",
  },
  {
    icon: "medal-ribbon",
    colors: "quaternary:#de1641",
    title: "World-Class Corporate Training",
    description:
      "Trusted by leading enterprises worldwide to deliver impactful, measurable, and scalable talent transformation programs.",
  },
] as const;

export default function LoginPage() {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [activeSlide, setActiveSlide] = useState(0);
  const [loginError, setLoginError] = useState(false);

  useEffect(() => {
    const timer = setInterval(() => {
      setActiveSlide((prev) => (prev + 1) % PROMO_SLIDES.length);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const currentSlide = PROMO_SLIDES[activeSlide] ?? PROMO_SLIDES[0];

  const handleLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError(false);
    void initializeKeycloak().catch((error: unknown) => {
      console.error("Could not start Keycloak login", error);
      setLoginError(true);
    });
  };

  return (
    <main className="grid min-h-screen w-full lg:grid-cols-[minmax(0,1fr)_minmax(420px,496px)] font-sans bg-white">
      {/* Left Promo Panel with Glassmorphic Card */}
      <section
        className="relative hidden lg:flex min-h-screen items-center justify-center p-12 bg-cover bg-center"
        style={{
          backgroundImage: `linear-gradient(rgba(12, 12, 12, 0.22), rgba(12, 12, 12, 0.22)), url('/brand/login-page.png')`,
        }}
        aria-label="MIS ExecuTrain"
      >
        {/* Glassmorphic Card with Smooth Slider */}
        <div className="flex w-full max-w-[430px] flex-col items-center gap-5 rounded-[28px] border border-white/20 bg-white/10 p-8 text-center text-white shadow-2xl backdrop-blur-xl">
          <div className="relative flex size-28 items-center justify-center">
            <LordIcon
              key={currentSlide.icon}
              src={currentSlide.icon}
              size={112}
              trigger="loop"
              colors={currentSlide.colors}
              className="drop-shadow-lg transition-transform duration-300 hover:scale-105"
            />
          </div>

          <div
            key={activeSlide}
            className="flex min-h-[104px] flex-col items-center justify-center gap-1.5 transition-all duration-500 animate-in fade-in slide-in-from-bottom-2"
          >
            <h1 className="text-2xl font-medium leading-snug text-white font-sans">
              {currentSlide.title}
            </h1>
            <p className="max-w-xs text-sm font-normal text-white/90 leading-relaxed font-sans">
              {currentSlide.description}
            </p>
          </div>

          {/* Animated Slider Dot Indicator with Cool Active State */}
          <div className="mt-1 inline-flex items-center justify-center gap-2.5 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 shadow-inner backdrop-blur-md">
            {PROMO_SLIDES.map((slide, index) => {
              const isActive = activeSlide === index;
              return (
                <button
                  key={index}
                  type="button"
                  onClick={() => setActiveSlide(index)}
                  aria-label={`Slide ${index + 1}: ${slide.title}`}
                  className={`h-2 rounded-full cursor-pointer transition-all duration-500 ${
                    isActive
                      ? "w-8 bg-[#DE1641] shadow-[0_0_14px_rgba(222,22,65,0.95),0_0_4px_rgba(222,22,65,1)]"
                      : "w-2 bg-white/40 hover:bg-white/80 hover:scale-125"
                  }`}
                />
              );
            })}
          </div>
        </div>
      </section>

      {/* Right Form Panel using Components */}
      <section className="flex min-h-screen items-center justify-center p-8 sm:p-12 border-l border-zinc-100 bg-white">
        <div className="w-full max-w-[384px] flex flex-col">
          <div className="mb-6">
            <Image
              src="/brand/ExecuTrain_logo.png"
              alt="ExecuTrain"
              width={160}
              height={40}
              className="h-10 w-auto object-contain"
              priority
            />
          </div>

          <h2 className="mb-6 text-2xl font-medium text-gray-600 font-sans">
            Login To The System
          </h2>

          <form onSubmit={handleLogin} className="flex flex-col gap-4">
            {loginError && (
              <p role="alert" className="text-sm text-rose-600">
                Login tidak dapat dimulai. Silakan muat ulang halaman dan coba lagi.
              </p>
            )}
            <Input
              label="Username or email"
              required
              placeholder="Username or your@mail.com"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
            />

            <Input
              label="Password"
              required
              type={showPassword ? "text" : "password"}
              placeholder="Your Password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              rightIcon={
                <button
                  type="button"
                  tabIndex={-1}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="flex items-center justify-center p-0.5 text-zinc-400 hover:text-rose-600 transition-colors cursor-pointer"
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <LordIcon
                    src="eye"
                    size={20}
                    trigger="hover"
                    target="button"
                    colors={
                      showPassword
                        ? "primary:#de1641,secondary:#de1641"
                        : "primary:#6b7280,secondary:#9ca3af"
                    }
                  />
                </button>
              }
            />

            <label className="inline-flex items-center gap-2 cursor-pointer select-none text-sm text-gray-600 font-sans">
              <input
                type="checkbox"
                checked={rememberMe}
                onChange={(e) => setRememberMe(e.target.checked)}
                className="size-4 rounded border-rose-600 accent-rose-600 cursor-pointer"
              />
              <span>Remember me</span>
            </label>

            <div className="h-px w-full bg-zinc-950/20 my-1" />

            <Button
              type="submit"
              variant="primary"
              fullWidth
              rightIcon="arrow-right"
              className="mt-1"
            >
              Sign In
            </Button>

            <p className="mt-3 text-center text-sm text-zinc-950/60 font-sans">
              <span>Forgot your password? </span>
              <Link
                href="/forgot-password"
                className="font-medium text-rose-600 hover:text-rose-700 transition-colors"
              >
                Click Here
              </Link>
            </p>
          </form>
        </div>
      </section>
    </main>
  );
}

