"use client";

import Link from "next/link";
import { UserAvatarButton } from "@/components/common/UserAvatarButton";

interface TopHeaderProps {
  title: string;
}

export function TopHeader({ title }: TopHeaderProps) {
  return (
    <header className="fixed top-0 inset-x-0 z-50 bg-surface/85 backdrop-blur-xl shadow-[0_1px_12px_rgba(15,30,27,0.03)]">
      <div className="h-16 px-4 max-w-120 mx-auto flex items-center justify-between">
        <Link href="/feed" className="min-h-12 flex items-center gap-2">
          <img
            alt="Verinoor App Logo"
            className="h-8 w-8 rounded-lg object-contain"
            src="/images/verinoor-mark.png"
          />
          <span className="text-lg leading-6 text-primary-dark font-bold tracking-tight">
            Verinoor
          </span>
        </Link>
        <div className="flex items-center gap-2.5">
          <h1 className="text-base leading-6 font-medium text-on-surface-variant">
            {title}
          </h1>
          <UserAvatarButton variant="light" />
        </div>
      </div>
    </header>
  );
}
