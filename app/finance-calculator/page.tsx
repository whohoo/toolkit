"use client";
import React, { useState, useMemo, useEffect } from "react";

type RepaymentMethod = "equal_interest" | "equal_principal";
type CompoundMethod = "annual" | "monthly" | "simple";

type MonthData = {
  period: number;
  // Loan
  loanPayment: number;
  loanPrincipal: number;
  loanInterest: number;
  loanCumulativePrincipal: number;
  loanRemainingPrincipal: number;
  // Finance
  financeStartPrincipal: number;
  financeInterest: number;
  financeTotal: number;
  financeRemaining: number;
};

// Input component to handle thousands separators
const NumberInput = ({ value, onChange, className }: { value: number, onChange: (v: number) => void, className?: string }) => {
  const [focused, setFocused] = useState(false);
  return (
    <input
      type={focused ? "number" : "text"}
      value={focused ? value : Number(value).toLocaleString('en-US')}
      onFocus={() => setFocused(true)}
      onBlur={() => setFocused(false)}
      onChange={(e) => {
        const str = e.target.value.replace(/,/g, '');
        onChange(str === '' ? 0 : Number(str));
      }}
      className={className}
    />
  );
};

export default function CalculatorPage() {
  const [isClient, setIsClient] = useState(false);

  // Loan State
  const [loanPrincipal, setLoanPrincipal] = useState(100000);
  const [loanYears, setLoanYears] = useState(30);
  const [loanRate, setLoanRate] = useState(2.6);
  const [method, setMethod] = useState<RepaymentMethod>("equal_interest");

  // Finance State
  const [financePrincipal, setFinancePrincipal] = useState(100000);
  const [financeYears, setFinanceYears] = useState(30);
  const [financeRate, setFinanceRate] = useState(2.6);
  const [compoundMethod, setCompoundMethod] = useState<CompoundMethod>("monthly");

  const [activeTab, setActiveTab] = useState<'loan' | 'finance'>('loan');
  const [isReversed, setIsReversed] = useState(false);

  // Load from localStorage on mount
  useEffect(() => {
    setIsClient(true);
    const saved = localStorage.getItem('calc_params');
    if (saved) {
      try {
        const p = JSON.parse(saved);
        if (p.loanPrincipal !== undefined) setLoanPrincipal(p.loanPrincipal);
        if (p.loanYears !== undefined) setLoanYears(p.loanYears);
        if (p.loanRate !== undefined) setLoanRate(p.loanRate);
        if (p.method !== undefined) setMethod(p.method);
        if (p.financePrincipal !== undefined) setFinancePrincipal(p.financePrincipal);
        if (p.financeYears !== undefined) setFinanceYears(p.financeYears);
        if (p.financeRate !== undefined) setFinanceRate(p.financeRate);
        if (p.compoundMethod !== undefined) setCompoundMethod(p.compoundMethod);
      } catch (e) {
        console.error("Failed to parse calc_params from localStorage", e);
      }
    }
  }, []);

  // Save to localStorage when parameters change
  useEffect(() => {
    if (isClient) {
      localStorage.setItem('calc_params', JSON.stringify({
        loanPrincipal, loanYears, loanRate, method,
        financePrincipal, financeYears, financeRate, compoundMethod
      }));
    }
  }, [isClient, loanPrincipal, loanYears, loanRate, method, financePrincipal, financeYears, financeRate, compoundMethod]);

  const schedule = useMemo(() => {
    const loanMonths = loanYears * 12;
    const loanMonthlyRate = loanRate / 12 / 100;
    
    const financeMonths = financeYears * 12;

    const maxMonths = Math.max(loanMonths, financeMonths);
    const data: MonthData[] = [];

    let currentLoanRemaining = loanPrincipal;
    let cumLoanPrincipal = 0;
    
    let equalInterestMonthlyPayment = 0;
    if (method === "equal_interest" && loanMonths > 0) {
      equalInterestMonthlyPayment =
        loanRate === 0
          ? loanPrincipal / loanMonths
          : (loanPrincipal * loanMonthlyRate * Math.pow(1 + loanMonthlyRate, loanMonths)) /
            (Math.pow(1 + loanMonthlyRate, loanMonths) - 1);
    }
    const monthlyPrincipalForEqualPrincipal = loanMonths > 0 ? loanPrincipal / loanMonths : 0;

    let currentFinanceBalance = financePrincipal;
    let earningPrincipal = financePrincipal; // Only used for simple interest

    for (let i = 1; i <= maxMonths; i++) {
      // --- LOAN ---
      let lPayment = 0;
      let lPrincipalPart = 0;
      let lInterest = 0;

      if (i <= loanMonths) {
        if (method === "equal_interest") {
          lPayment = equalInterestMonthlyPayment;
          lInterest = currentLoanRemaining * loanMonthlyRate;
          lPrincipalPart = lPayment - lInterest;
        } else {
          lPrincipalPart = monthlyPrincipalForEqualPrincipal;
          lInterest = currentLoanRemaining * loanMonthlyRate;
          lPayment = lPrincipalPart + lInterest;
        }

        cumLoanPrincipal += lPrincipalPart;
        currentLoanRemaining -= lPrincipalPart;
        if (currentLoanRemaining < 0.01) currentLoanRemaining = 0;
      }

      // --- FINANCE ---
      let fStart = currentFinanceBalance;
      let fInterest = 0;
      
      if (compoundMethod === "monthly") {
        fInterest = fStart * (financeRate / 12 / 100);
      } else if (compoundMethod === "annual") {
        // Equivalent monthly rate to match the annual compound rate exactly
        const equivMonthlyRate = Math.pow(1 + financeRate / 100, 1 / 12) - 1;
        fInterest = fStart * equivMonthlyRate;
      } else if (compoundMethod === "simple") {
        fInterest = earningPrincipal * (financeRate / 12 / 100);
      }

      let fTotal = fStart + fInterest;
      let fRemaining = fTotal - lPayment; // 扣除当月房贷月供

      data.push({
        period: i,
        loanPayment: lPayment,
        loanPrincipal: lPrincipalPart,
        loanInterest: lInterest,
        loanCumulativePrincipal: cumLoanPrincipal,
        loanRemainingPrincipal: currentLoanRemaining,
        
        financeStartPrincipal: fStart,
        financeInterest: fInterest,
        financeTotal: fTotal,
        financeRemaining: fRemaining,
      });

      currentFinanceBalance = fRemaining;
      
      if (compoundMethod === "simple") {
        earningPrincipal = Math.min(earningPrincipal, currentFinanceBalance);
        if (earningPrincipal < 0) earningPrincipal = 0;
      }
    }

    return data;
  }, [loanPrincipal, loanYears, loanRate, method, financePrincipal, financeYears, financeRate, compoundMethod]);

  const displaySchedule = useMemo(() => {
    return isReversed ? [...schedule].reverse() : schedule;
  }, [schedule, isReversed]);

  // Loan Summaries
  const loanMonths = loanYears * 12;
  const totalLoanCost = schedule.reduce((sum, r) => sum + r.loanPayment, 0);
  const totalLoanInterest = schedule.reduce((sum, r) => sum + r.loanInterest, 0);
  const firstMonthPayment = schedule[0]?.loanPayment || 0;
  const lastMonthPayment = loanMonths > 0 && loanMonths <= schedule.length ? schedule[loanMonths - 1]?.loanPayment : 0;
  const interestRatio = loanPrincipal > 0 ? (totalLoanInterest / loanPrincipal) * 100 : 0;

  // Finance Summaries (Pure accumulation without withdrawing loan)
  let pureFinanceTotal = financePrincipal;
  if (compoundMethod === "monthly") {
    pureFinanceTotal = financePrincipal * Math.pow(1 + (financeRate / 12 / 100), financeYears * 12);
  } else if (compoundMethod === "annual") {
    pureFinanceTotal = financePrincipal * Math.pow(1 + (financeRate / 100), financeYears);
  } else if (compoundMethod === "simple") {
    pureFinanceTotal = financePrincipal * (1 + (financeRate / 100) * financeYears);
  }

  const pureFinanceReturn = pureFinanceTotal - financePrincipal;
  const avgAnnualReturn = financeYears > 0 ? pureFinanceReturn / financeYears : 0;
  const actualAnnualizedRate = financeYears > 0 ? (Math.pow(pureFinanceTotal / financePrincipal, 1 / financeYears) - 1) * 100 : 0;
  const yearsToDouble = actualAnnualizedRate > 0 ? Math.log(2) / Math.log(1 + actualAnnualizedRate / 100) : 0;
  const ruleOf72 = financeRate > 0 ? 72 / financeRate : 0;

  // Avoid hydration mismatch rendering on first client load for values from localstorage
  if (!isClient) return null;

  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-950 p-4 font-sans text-sm">
      <div className="max-w-[1600px] mx-auto flex flex-col xl:flex-row gap-4 items-start">
        
        {/* Left Panel - Parameters & Summaries */}
        <div className="w-full xl:w-[320px] flex flex-col gap-4 shrink-0">
          
          {/* 1. Loan Parameters */}
          <div className="bg-white dark:bg-gray-800 rounded shadow border border-[#93c5fd] dark:border-blue-900 overflow-hidden">
            <div className="bg-[#3b82f6] text-white px-3 py-2 font-semibold flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z"></path></svg>
              贷款参数设置
            </div>
            <div className="p-3 space-y-3">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-1">
                <span className="text-gray-700 dark:text-gray-300 font-medium">贷款金额 (元)</span>
                <NumberInput 
                  value={loanPrincipal} 
                  onChange={setLoanPrincipal}
                  className="w-28 text-right text-[#3b82f6] font-bold bg-blue-50 dark:bg-gray-900 border border-blue-200 dark:border-gray-600 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-500" 
                />
              </div>
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-1">
                <span className="text-gray-700 dark:text-gray-300 font-medium">贷款年限 (年)</span>
                <input type="number" value={loanYears} onChange={e => setLoanYears(Number(e.target.value))}
                  className="w-28 text-right text-[#3b82f6] font-bold bg-blue-50 dark:bg-gray-900 border border-blue-200 dark:border-gray-600 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-500" />
              </div>
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-1">
                <span className="text-gray-700 dark:text-gray-300 font-medium">年利率</span>
                <div className="relative w-28">
                  <input type="number" step="0.01" value={loanRate} onChange={e => setLoanRate(Number(e.target.value))}
                    className="w-full text-right text-[#3b82f6] font-bold bg-blue-50 dark:bg-gray-900 border border-blue-200 dark:border-gray-600 rounded px-1.5 py-0.5 pr-5 focus:outline-none focus:ring-1 focus:ring-blue-500" />
                  <span className="absolute right-1 top-1 text-[#3b82f6] text-xs">%</span>
                </div>
              </div>
              <div className="flex items-center justify-between pb-1">
                <span className="text-gray-700 dark:text-gray-300 font-medium">还款方式</span>
                <select value={method} onChange={e => setMethod(e.target.value as RepaymentMethod)}
                  className="w-28 text-right text-red-500 font-bold bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-600 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-blue-500 appearance-none" style={{ textAlignLast: 'right' }}>
                  <option value="equal_interest">等额本息</option>
                  <option value="equal_principal">等额本金</option>
                </select>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-gray-700/50 px-3 py-1 text-[11px] text-gray-500 italic">
              💡 蓝色=可修改输入项 黑色=自动计算
            </div>
          </div>

          {/* 2. Loan Summary */}
          <div className="bg-white dark:bg-gray-800 rounded shadow border border-[#93c5fd] dark:border-blue-900 overflow-hidden">
            <div className="bg-[#1e40af] text-white px-3 py-2 font-semibold flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"></path></svg>
              计算结果汇总
            </div>
            <table className="w-full">
              <tbody>
                <tr className="border-b border-blue-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">月供 (元)</td>
                  <td className="py-2 px-3 text-right font-bold text-[#15803d] bg-[#f0fdf4] dark:bg-gray-800/80">{firstMonthPayment.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                </tr>
                <tr className="border-b border-blue-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">还款总额 (元)</td>
                  <td className="py-2 px-3 text-right font-bold text-[#15803d] bg-[#f0fdf4] dark:bg-gray-800/80">{totalLoanCost.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                </tr>
                <tr className="border-b border-blue-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">支付总利息 (元)</td>
                  <td className="py-2 px-3 text-right font-bold text-[#15803d] bg-[#f0fdf4] dark:bg-gray-800/80">{totalLoanInterest.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                </tr>
                <tr className="border-b border-blue-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">首月还款 (元)</td>
                  <td className="py-2 px-3 text-right font-bold text-[#15803d] bg-[#f0fdf4] dark:bg-gray-800/80">{firstMonthPayment.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                </tr>
                <tr className="border-b border-blue-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">末月还款 (元)</td>
                  <td className="py-2 px-3 text-right font-bold text-[#15803d] bg-[#f0fdf4] dark:bg-gray-800/80">{lastMonthPayment.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                </tr>
                <tr className="bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">利息/本金比</td>
                  <td className="py-2 px-3 text-right font-bold text-[#15803d] bg-[#f0fdf4] dark:bg-gray-800/80">{interestRatio.toFixed(2)}%</td>
                </tr>
              </tbody>
            </table>
          </div>

          {/* 3. Finance Parameters */}
          <div className="bg-white dark:bg-gray-800 rounded shadow border border-[#86efac] dark:border-green-900 overflow-hidden mt-2">
            <div className="bg-[#16a34a] text-white px-3 py-2 font-semibold flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z"></path></svg>
              理财参数设置
            </div>
            <div className="p-3 space-y-3">
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-1">
                <span className="text-gray-700 dark:text-gray-300 font-medium">理财本金 (元)</span>
                <NumberInput 
                  value={financePrincipal} 
                  onChange={setFinancePrincipal}
                  className="w-28 text-right text-[#3b82f6] font-bold bg-blue-50 dark:bg-gray-900 border border-blue-200 dark:border-gray-600 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-green-500" 
                />
              </div>
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-1">
                <span className="text-gray-700 dark:text-gray-300 font-medium">年化收益率</span>
                <div className="relative w-28">
                  <input type="number" step="0.01" value={financeRate} onChange={e => setFinanceRate(Number(e.target.value))}
                    className="w-full text-right text-[#3b82f6] font-bold bg-blue-50 dark:bg-gray-900 border border-blue-200 dark:border-gray-600 rounded px-1.5 py-0.5 pr-5 focus:outline-none focus:ring-1 focus:ring-green-500" />
                  <span className="absolute right-1 top-1 text-[#3b82f6] text-xs">%</span>
                </div>
              </div>
              <div className="flex items-center justify-between border-b border-gray-100 dark:border-gray-700 pb-1">
                <span className="text-gray-700 dark:text-gray-300 font-medium">投资年限 (年)</span>
                <input type="number" value={financeYears} onChange={e => setFinanceYears(Number(e.target.value))}
                  className="w-28 text-right text-[#3b82f6] font-bold bg-blue-50 dark:bg-gray-900 border border-blue-200 dark:border-gray-600 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-green-500" />
              </div>
              <div className="flex items-center justify-between pb-1">
                <span className="text-gray-700 dark:text-gray-300 font-medium">复利方式</span>
                <select value={compoundMethod} onChange={e => setCompoundMethod(e.target.value as CompoundMethod)}
                  className="w-28 text-right text-[#3b82f6] font-bold bg-white dark:bg-gray-900 border border-gray-200 dark:border-gray-600 rounded px-1.5 py-0.5 focus:outline-none focus:ring-1 focus:ring-green-500 appearance-none" style={{ textAlignLast: 'right' }}>
                  <option value="monthly">按月复利</option>
                  <option value="annual">按年复利</option>
                  <option value="simple">单利</option>
                </select>
              </div>
            </div>
            <div className="bg-gray-50 dark:bg-gray-700/50 px-3 py-1 text-[11px] text-gray-500 italic">
              💡 蓝色=可修改输入项 黑色=自动计算
            </div>
          </div>

          {/* 4. Finance Summary */}
          <div className="bg-white dark:bg-gray-800 rounded shadow border border-[#86efac] dark:border-green-900 overflow-hidden">
            <div className="bg-[#14532d] text-white px-3 py-2 font-semibold flex items-center gap-2">
              <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M13 7h8m0 0v8m0-8l-8 8-4-4-6 6"></path></svg>
              收益汇总
            </div>
            <table className="w-full">
              <tbody>
                <tr className="border-b border-green-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">最终本息合计 (元)</td>
                  <td className="py-2 px-3 text-right font-bold text-black dark:text-white bg-[#eef7f0] dark:bg-gray-800/80">{pureFinanceTotal.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                </tr>
                <tr className="border-b border-green-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">总收益 (元)</td>
                  <td className="py-2 px-3 text-right font-bold text-black dark:text-white bg-[#eef7f0] dark:bg-gray-800/80">{pureFinanceReturn.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                </tr>
                <tr className="border-b border-green-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">年均收益 (元)</td>
                  <td className="py-2 px-3 text-right font-bold text-black dark:text-white bg-[#eef7f0] dark:bg-gray-800/80">{avgAnnualReturn.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                </tr>
                <tr className="border-b border-green-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">实际年化收益率</td>
                  <td className="py-2 px-3 text-right font-bold text-black dark:text-white bg-[#eef7f0] dark:bg-gray-800/80">{actualAnnualizedRate.toFixed(3)}%</td>
                </tr>
                <tr className="border-b border-green-50 dark:border-gray-700 bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">翻倍所需年数</td>
                  <td className="py-2 px-3 text-right font-bold text-black dark:text-white bg-[#eef7f0] dark:bg-gray-800/80">{yearsToDouble.toFixed(2)}</td>
                </tr>
                <tr className="bg-[#f8fafc] dark:bg-gray-800">
                  <td className="py-2 px-3 font-medium text-gray-700 dark:text-gray-300">72法则估算 (年)</td>
                  <td className="py-2 px-3 text-right font-bold text-black dark:text-white bg-[#eef7f0] dark:bg-gray-800/80">{ruleOf72.toFixed(2)}</td>
                </tr>
              </tbody>
            </table>
          </div>

        </div>

        {/* Right Panel - The Two Data Tables */}
        <div className="flex-1 w-full bg-white dark:bg-gray-800 rounded shadow border border-gray-200 dark:border-gray-700 overflow-hidden flex flex-col xl:h-[85vh] min-h-[600px]">
          
          {/* Mobile Tabs */}
          <div className="flex xl:hidden border-b border-gray-200 dark:border-gray-700">
            <button 
              onClick={() => setActiveTab('loan')}
              className={`flex-1 py-3 text-center text-sm font-semibold transition-colors ${activeTab === 'loan' ? 'bg-[#3b82f6] text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'}`}
            >
              还款计划明细表
            </button>
            <button 
              onClick={() => setActiveTab('finance')}
              className={`flex-1 py-3 text-center text-sm font-semibold transition-colors ${activeTab === 'finance' ? 'bg-[#16a34a] text-white' : 'bg-gray-100 dark:bg-gray-800 text-gray-600 dark:text-gray-300'}`}
            >
              逐月收益明细
            </button>
          </div>

          {/* Scrollable area containing both tables side-by-side on desktop or active tab on mobile */}
          <div className="flex-1 overflow-auto bg-gray-100 dark:bg-gray-900 p-2 md:p-4">
            <div className="flex flex-col xl:flex-row gap-4 w-full h-full">
              
              {/* Blue Table - Loan Schedule */}
              <div className={`${activeTab === 'loan' ? 'flex' : 'hidden xl:flex'} flex-1 bg-white dark:bg-gray-800 shadow rounded overflow-hidden flex-col border border-blue-200 dark:border-blue-900`}>
                <div className="hidden xl:block bg-[#3b82f6] text-white px-2 py-2 font-semibold text-center sticky top-0 z-20">
                  还款计划明细表
                </div>
                <div className="flex-1 overflow-auto">
                  <table className="w-full text-center border-collapse">
                    <thead className="bg-[#3b82f6] text-white sticky top-0 z-10 shadow-sm text-xs select-none">
                      <tr>
                        <th 
                          className="py-2 px-2 font-medium border-r border-blue-400/30 cursor-pointer hover:bg-blue-600 transition-colors" 
                          onClick={() => setIsReversed(!isReversed)}
                        >
                          期数 <span className="inline-block w-3">{isReversed ? '↑' : '↓'}</span>
                        </th>
                        <th className="py-2 px-2 font-medium border-r border-blue-400/30">月供 (元)</th>
                        <th className="py-2 px-2 font-medium border-r border-blue-400/30 hidden sm:table-cell">本金 (元)</th>
                        <th className="py-2 px-2 font-medium border-r border-blue-400/30 hidden sm:table-cell">利息 (元)</th>
                        <th className="py-2 px-2 font-medium border-r border-blue-400/30">累计本金</th>
                        <th className="py-2 px-2 font-medium">剩余本金</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs text-gray-700 dark:text-gray-300">
                      {displaySchedule.map((row) => row.period <= loanMonths && (
                        <tr key={`loan-${row.period}`} className="border-b border-gray-100 dark:border-gray-700 hover:bg-blue-50 dark:hover:bg-gray-700">
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700 text-gray-500">{row.period}</td>
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700">{row.loanPayment.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700 hidden sm:table-cell">{row.loanPrincipal.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700 hidden sm:table-cell">{row.loanInterest.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700 font-medium">{row.loanCumulativePrincipal.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td className="py-2 px-2">{row.loanRemainingPrincipal.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Green Table - Finance Return Detail */}
              <div className={`${activeTab === 'finance' ? 'flex' : 'hidden xl:flex'} flex-1 bg-white dark:bg-gray-800 shadow rounded overflow-hidden flex-col border border-green-200 dark:border-green-900`}>
                <div className="hidden xl:block bg-[#16a34a] text-white px-2 py-2 font-semibold text-center sticky top-0 z-20">
                  逐月收益明细
                </div>
                <div className="flex-1 overflow-auto">
                  <table className="w-full text-center border-collapse">
                    <thead className="bg-[#16a34a] text-white sticky top-0 z-10 shadow-sm text-xs select-none">
                      <tr>
                        <th 
                          className="py-2 px-2 font-medium border-r border-green-400/30 cursor-pointer hover:bg-green-600 transition-colors"
                          onClick={() => setIsReversed(!isReversed)}
                        >
                          本金 <span className="inline-block w-3">{isReversed ? '↑' : '↓'}</span>
                        </th>
                        <th className="py-2 px-2 font-medium border-r border-green-400/30">利息</th>
                        <th className="py-2 px-2 font-medium border-r border-green-400/30 hidden sm:table-cell">理财本息</th>
                        <th className="py-2 px-2 font-medium border-r border-blue-400/30 bg-[#3b82f6]">还款金额</th>
                        <th className="py-2 px-2 font-medium">剩余本金</th>
                      </tr>
                    </thead>
                    <tbody className="text-xs text-gray-700 dark:text-gray-300">
                      {displaySchedule.map((row) => (
                        <tr key={`finance-${row.period}`} className="border-b border-gray-100 dark:border-gray-700 hover:bg-green-50 dark:hover:bg-gray-700">
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700">{row.financeStartPrincipal.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700">{row.financeInterest.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700 hidden sm:table-cell">{row.financeTotal.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                          <td className="py-2 px-2 border-r border-gray-100 dark:border-gray-700 font-medium">{row.loanPayment > 0 ? row.loanPayment.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2}) : '-'}</td>
                          <td className="py-2 px-2 font-medium text-black dark:text-white">{row.financeRemaining.toLocaleString('zh-CN', {minimumFractionDigits: 2, maximumFractionDigits: 2})}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
