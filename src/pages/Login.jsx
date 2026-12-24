import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { toast } from "react-toastify";
import { signIn } from "../services/authService";
import { ErrorBox } from "../ui";

// اسم المحل
const SHOP_NAME = "شركة الجميل";

const inputClass =
  "h-15! w-full rounded-md! border! border-[#c9d8f5]! bg-[#e8f0fe]! px-4 text-right outline-none focus:border-[#7ba7ee]!";

export default function Login() {
  const [form, setForm] = useState({ email: "", password: "" });
  const [show, setShow] = useState(false);

  const login = useMutation({
    mutationFn: signIn,
    onSuccess: () => toast.success("تم تسجيل الدخول"),
  });

  const change = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  return (
    <main className="fixed inset-0 flex items-center justify-center overflow-hidden bg-[#f0f1f6] px-4">
      {/* نموذج تسجيل الدخول */}
      <div className="relative z-10 mx-auto w-full max-w-xl">
        <form
          className="space-y-6 rounded-xl bg-white p-5 shadow-lg sm:p-6 md:p-10"
          onSubmit={(e) => {
            e.preventDefault();
            login.mutate(form);
          }}>
          {/* العنوان */}
          <div className="flex flex-col items-center gap-2">
            <p className="bg-linear-to-l from-[#00eaff] to-[#5066e8] bg-clip-text text-3xl leading-relaxed font-bold text-transparent">
              {SHOP_NAME}
            </p>

            <span className="h-1 w-16 rounded-full bg-linear-to-l from-[#00eaff] to-[#5066e8]" />

            <h1 className="mt-2 text-2xl font-bold text-gray-600">
              تسجيل دخول
            </h1>
          </div>

          {/* البريد الإلكتروني */}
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

          {/* كلمة المرور */}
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

          {/* إظهار كلمة المرور */}
          <label className="flex items-center gap-2 text-sm text-gray-500">
            <input
              type="checkbox"
              checked={show}
              onChange={() => setShow(!show)}
            />
            إظهار كلمة المرور
          </label>

          {/* رسائل الخطأ */}
          <ErrorBox error={login.error} />

          {/* زر الدخول */}
          <button
            type="submit"
            disabled={login.isPending}
            className="h-17 w-full cursor-pointer rounded-md bg-linear-to-l from-[#00eaff] to-[#5066e8] font-bold text-white shadow-lg transition duration-300 hover:opacity-90 disabled:opacity-50">
            {login.isPending ? "جاري الدخول…" : "تسجيل دخول"}
          </button>
        </form>
      </div>

      {/* خلفية الأمواج للجوال والكمبيوتر */}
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
