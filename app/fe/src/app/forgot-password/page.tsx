"use client";

import { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { Button } from "@mis/ui/button";
import { Input } from "@mis/ui/input";
import { LordIcon } from "@mis/ui/lord-icon";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
  };

  return (
    <main className="grid min-h-screen w-full lg:grid-cols-[minmax(0,1fr)_minmax(420px,496px)] font-sans bg-white">
      {/* Left Promo Panel with Glassmorphic Card */}
      <section
        className="relative hidden lg:flex min-h-screen items-center justify-center p-12 bg-cover bg-center"
        style={{
          backgroundImage: `linear-gradient(rgba(12, 12, 12, 0.22), rgba(12, 12, 12, 0.22)), url('/brand/forgot-password-page.png')`,
        }}
        aria-label="Password recovery"
      >
        {/* Glassmorphic Card */}
        <div className="flex w-full max-w-[430px] flex-col items-center gap-5 rounded-[28px] border border-white/20 bg-white/10 p-8 text-center text-white shadow-2xl backdrop-blur-xl">
          <div className="relative flex size-28 items-center justify-center">
            <LordIcon
              src="mail-key"
              size={112}
              trigger="loop"
              colors="primary:#de1641"
              className="drop-shadow-lg transition-transform duration-300 hover:scale-105"
            />
          </div>
          <div className="flex flex-col gap-1.5">
            <h1 className="text-2xl font-medium leading-snug text-white font-sans">
              Forgot your password?
            </h1>
            <p className="max-w-xs text-sm font-normal text-white/90 leading-relaxed font-sans">
              Don&apos;t worry, it happens. Enter your email address and we&apos;ll send you a link to securely reset your password and get you back on track.
            </p>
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

          <div className="mb-6 flex flex-col gap-1">
            <h2 className="text-2xl font-medium text-gray-600 font-sans">
              Forgot your password
            </h2>
            <p className="text-sm text-zinc-950/60 font-sans">
              Please enter the email address you&apos;d like your password reset information sent to
            </p>
          </div>

          {submitted ? (
            <div className="flex flex-col gap-4 rounded-2xl border border-rose-100 bg-rose-50/50 p-5 text-center">
              <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-rose-100 text-rose-600">
                <LordIcon src="mail" size={24} colors="primary:#de1641,secondary:#de1641" />
              </div>
              <p className="text-sm text-gray-700 font-sans">
                If an account exists for <span className="font-semibold text-gray-900">{email}</span>, you will receive password reset instructions shortly.
              </p>
              <Link
                href="/login"
                className="mt-2 flex min-h-10 w-full items-center justify-center rounded-full bg-transparent px-4 font-sans text-[15px] font-medium text-[#DE1641] transition-all duration-200 hover:bg-[#DE16411A] hover:text-[#DE1641]"
              >
                Back to Login
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="flex flex-col gap-4">
              <Input
                label="Username or email"
                required
                placeholder="Username or your@mail.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />

              <div className="h-px w-full bg-zinc-950/20 my-1" />

              <Button
                type="submit"
                variant="primary"
                fullWidth
                rightIcon="arrow-right"
                className="mt-1"
              >
                Request Reset Link
              </Button>

              <Link
                href="/login"
                className="flex min-h-10 w-full items-center justify-center rounded-full bg-transparent px-4 font-sans text-[15px] font-medium text-[#DE1641] transition-all duration-200 hover:bg-[#DE16411A] hover:text-[#DE1641]"
              >
                Back to Login
              </Link>
            </form>
          )}
        </div>
      </section>
    </main>
  );
}

