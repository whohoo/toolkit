import Link from "next/link";

export default function Home() {
  return (
    <div className="flex flex-col min-h-screen items-center justify-center bg-zinc-50 font-sans dark:bg-zinc-950">
      <Link 
        href="/finance-calculator"
        className="px-8 py-4 bg-black text-white dark:bg-white dark:text-black rounded-full font-medium text-lg shadow-lg hover:shadow-xl hover:-translate-y-1 transition-all duration-200 ease-in-out"
      >
        进入房贷计算器 (Finance Calculator)
      </Link>
    </div>
  );
}
