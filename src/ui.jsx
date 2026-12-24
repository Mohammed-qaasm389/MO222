import { mapError } from "./lib/errors";

export const Field = ({ label, ...p }) => (
  <label className="block">
    <span className="mb-1 block text-sm text-slate-400">{label}</span>
    <input className="input" {...p} />
  </label>
);

export const ErrorBox = ({ error, retry }) =>
  error ? (
    <div
      role="alert"
      className="my-3 flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 p-4 text-red-300 shadow-sm">
      <svg
        width="22"
        height="22"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        className="shrink-0"
        aria-hidden="true">
        <circle cx="12" cy="12" r="10" />
        <path d="M12 7v6M12 17h.01" />
      </svg>
      <p className="flex-1 text-sm font-bold">
        {typeof error === "string" ? error : mapError(error)}
      </p>
      {retry && (
        <button
          type="button"
          className="shrink-0 cursor-pointer rounded-lg bg-red-300 px-3 py-1.5 text-sm font-bold text-white hover:opacity-90"
          onClick={() => retry()}>
          أعد المحاولة
        </button>
      )}
    </div>
  ) : null;

export const LoaderIcon = (props) => (
  <svg
    xmlns="http://www.w3.org/2000/svg"
    width="24"
    height="24"
    viewBox="0 0 24 24"
    fill="currentColor"
    {...props}>
    {[0, 180].map((deg) => (
      <g key={deg} transform={`rotate(${deg} 12 12)`}>
        <path
          d="M4.3 14.1A8 8 0 0 1 12.5 4"
          fill="none"
          stroke="currentColor"
          strokeWidth="3.5"
          strokeLinecap="round"
        />
        <path
          d="M12 1L18 4L12 7Z"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinejoin="round"
        />
      </g>
    ))}
  </svg>
);

export const Loading = () => (
  <div
    role="status"
    aria-label="جارٍ التحميل"
    className="flex justify-center p-6 text-[#466bb0]">
    <LoaderIcon
      width="60"
      height="60"
      className="animate-spin"
      aria-hidden="true"
    />
  </div>
);
