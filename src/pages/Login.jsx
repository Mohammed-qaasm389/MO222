import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { signIn } from "../services/authService";
import { ErrorBox } from "../ui";

// عدّل بيانات محلك هنا
const SHOP_NAME = "شركة الجميل";

// علامة ! ضرورية حتى تغلب تنسيق الحقول العام في index.css
const inputClass =
  "h-15! w-full rounded-md! border! border-[#c9d8f5]! bg-[#e8f0fe]! px-4 text-right outline-none focus:border-[#7ba7ee]!";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [show, setShow] = useState(false);
  const login = useMutation({ mutationFn: signIn });
  const change = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#f0f1f6] px-4 py-10">
      <div className="relative z-10 mx-auto flex max-w-5xl flex-col-reverse gap-4 md:flex-row-reverse">
        <aside className="flex flex-col items-center justify-center gap-5 rounded-xl bg-white p-8 text-center md:w-1/3">
          <div className="flex h-24 w-24 items-center justify-center rounded-full bg-[#4a45f5] text-2xl font-bold text-white">
            <img src="/mmmm.png" className="h-32 w-60 object-cover" />
          </div>
        </aside>

        <form
          className="flex-1 space-y-6 rounded-xl bg-white p-6 md:p-10"
          onSubmit={(e) => {
            e.preventDefault();
            login.mutate(form);
          }}>
          <div className="text-center">
            <p className="text-2xl font-bold text-[#4a45f5]">{SHOP_NAME}</p>
            <h1 className="mt-3 text-2xl font-bold text-gray-600">
              تسجيل دخول
            </h1>
          </div>

          <input
            type="email"
            aria-label="البريد الإلكتروني"
            placeholder="البريد الإلكتروني"
            autoComplete="email"
            required
            className={inputClass}
            value={form.email}
            onChange={change("email")}
          />
          <input
            type={show ? "text" : "password"}
            aria-label="كلمة المرور"
            placeholder="كلمة المرور"
            autoComplete="current-password"
            required
            className={inputClass}
            value={form.password}
            onChange={change("password")}
          />

          <label className="flex items-center gap-2 text-sm text-gray-500">
            <input
              type="checkbox"
              checked={show}
              onChange={() => setShow(!show)}
            />
            إظهار كلمة المرور
          </label>

          <ErrorBox error={login.error} />

          <button
            type="submit"
            disabled={login.isPending}
            className="h-17 w-full cursor-pointer rounded-md bg-linear-to-l from-[#00eaff] to-[#5066e8] font-bold text-white shadow-lg disabled:opacity-50">
            {login.isPending ? "جارٍ الدخول…" : "تسجيل دخول"}
          </button>
        </form>
      </div>

      <svg
        className="pointer-events-none absolute inset-x-0 bottom-0 h-60 w-full"
        viewBox="0 0 1440 240"
        preserveAspectRatio="none"
        aria-hidden="true">
        <path
          className="wave wave-1"
          fill="#d7f1f9"
          d="M0 70C240 20 480 20 720 70S1200 120 1440 70S1920 20 2160 70S2640 120 2880 70V240H0Z"
        />
        <path
          className="wave wave-2"
          fill="#a9e0f8"
          d="M0 105C240 60 480 60 720 105S1200 150 1440 105S1920 60 2160 105S2640 150 2880 105V240H0Z"
        />
        <path
          className="wave wave-3"
          fill="#7badf0"
          d="M0 140C240 105 480 105 720 140S1200 175 1440 140S1920 105 2160 140S2640 175 2880 140V240H0Z"
        />
      </svg>
    </main>
  );
}
