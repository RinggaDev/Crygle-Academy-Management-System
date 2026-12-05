"use client";

import { useActionState } from "react";
import { AlertCircle, LogIn } from "lucide-react";
import { loginAction, type LoginState } from "./actions";

const initialState: LoginState = { error: null };

export function LoginForm({ initialReason }: { initialReason?: string }) {
  const [state, formAction, pending] = useActionState(loginAction, initialState);

  const errorMessage =
    state.error ??
    (initialReason === "auth"
      ? "Silakan masuk terlebih dahulu untuk membuka workspace."
      : null);

  return (
    <form action={formAction} className="space-y-5">
      {errorMessage && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-lg border border-[#edc8cc] bg-[#fff4f4] px-3.5 py-3 text-xs text-[#b44954]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="space-y-1.5">
        <label htmlFor="email" className="block text-xs font-medium text-[#626877]">
          Email
        </label>
        <input
          id="email"
          name="email"
          type="email"
          autoComplete="email"
          required
          placeholder="nama@crygle.local"
          className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-sm text-[#20232c] outline-none transition focus:border-[#235F9C] focus:ring-3 focus:ring-[#f0f5fa]"
        />
      </div>

      <div className="space-y-1.5">
        <label htmlFor="password" className="block text-xs font-medium text-[#626877]">
          Kata sandi
        </label>
        <input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          placeholder="Masukkan kata sandi"
          className="w-full rounded-lg border border-[#dfe2e9] bg-white px-3 py-2.5 text-sm text-[#20232c] outline-none transition focus:border-[#235F9C] focus:ring-3 focus:ring-[#f0f5fa]"
        />
      </div>

      <button
        type="submit"
        disabled={pending}
        className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#235F9C] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#1B4B7C] disabled:cursor-wait disabled:opacity-60"
      >
        <LogIn className="h-4 w-4" />
        {pending ? "Memproses..." : "Masuk"}
      </button>
    </form>
  );
}
