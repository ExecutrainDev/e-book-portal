"use client";

import type { ReactNode } from "react";
import Image from "next/image";
import { Button } from "./button";
import { LordIcon } from "./lord-icon";

export type NavbarVariant = "Default" | "Form";

export type NavbarProps = {
  variant?: NavbarVariant;
  backLabel?: string;
  onBack?: () => void;
  brandSrc?: string;
  leftActions?: ReactNode;
  rightActions?: ReactNode;
  children?: ReactNode;
  className?: string;
};

export function Navbar({
  variant = "Default",
  backLabel = "Back to Monitor Class",
  onBack,
  brandSrc = "/brand/ExecuTrain_logo.png",
  leftActions,
  rightActions,
  children,
  className = "",
}: NavbarProps) {
  if (variant === "Form") {
    return (
      <header
        data-variant="Form"
        className={`sticky top-0 z-40 w-full px-8 py-3 bg-white outline outline-1 outline-offset-[-1px] outline-rose-50 inline-flex justify-between items-center overflow-hidden ${className}`}
      >
        <Button
          variant="gray"
          size="default"
          leftIcon="chevron-left"
          onClick={onBack}
          data-color="Ghost"
          className="!font-sans !text-base !font-medium"
        >
          {backLabel}
        </Button>

        <div className="w-40 h-10 relative overflow-hidden flex items-center justify-center">
          <Image
            src={brandSrc}
            alt="ExecuTrain"
            width={160}
            height={40}
            priority
            className="h-10 w-40 object-contain"
          />
        </div>

        <div className="invisible" aria-hidden="true">
          <Button
            variant="gray"
            size="default"
            leftIcon="chevron-left"
            tabIndex={-1}
            data-color="Ghost"
            className="!font-sans !text-base !font-medium"
          >
            {backLabel}
          </Button>
        </div>
      </header>
    );
  }

  return (
    <header
      data-variant="Default"
      className={`sticky top-0 z-40 flex min-h-[68px] items-center justify-between border-b border-rose-50 bg-white px-4 py-3 md:px-8 ${className}`}
    >
      <div className="flex min-w-0 flex-1 items-center gap-4">
        <Image
          src={brandSrc}
          alt="ExecuTrain"
          width={160}
          height={40}
          priority
          className="h-10 w-40 shrink-0 object-contain"
        />
        {leftActions}
      </div>
      <div className="flex shrink-0 items-center gap-3">
        {rightActions}
        {children}
      </div>
    </header>
  );
}

