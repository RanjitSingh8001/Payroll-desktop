import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { format } from 'date-fns';
import { Employee, Attendance, CompanySettings, SalaryBreakdown } from '../types';
import { getMonthName, applyRounding } from './calculations';
import Decimal from 'decimal.js';

// Shorter format for tables (right-aligned amounts)
function formatPDFAmount(amount: Decimal | number | string): string {
  const num = typeof amount === 'object' ? amount.toNumber() : Number(amount);
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// Convert number to words (Indian format)
function numberToWords(num: number): string {
  if (num === 0) return 'Zero Rupees Only';
  
  const ones = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
    'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen'];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];
  
  const numToWords = (n: number): string => {
    if (n < 20) return ones[n];
    if (n < 100) return tens[Math.floor(n / 10)] + (n % 10 ? ' ' + ones[n % 10] : '');
    if (n < 1000) return ones[Math.floor(n / 100)] + ' Hundred' + (n % 100 ? ' ' + numToWords(n % 100) : '');
    if (n < 100000) return numToWords(Math.floor(n / 1000)) + ' Thousand' + (n % 1000 ? ' ' + numToWords(n % 1000) : '');
    if (n < 10000000) return numToWords(Math.floor(n / 100000)) + ' Lakh' + (n % 100000 ? ' ' + numToWords(n % 100000) : '');
    return numToWords(Math.floor(n / 10000000)) + ' Crore' + (n % 10000000 ? ' ' + numToWords(n % 10000000) : '');
  };
  
  const rupees = Math.floor(num);
  const paise = Math.round((num - rupees) * 100);
  
  let result = numToWords(rupees) + ' Rupees';
  if (paise > 0) {
    result += ' and ' + numToWords(paise) + ' Paise';
  }
  result += ' Only';
  
  return result;
}

// Professional Paper-Style Salary Slip Generator
export async function generateSalarySlip(
  employee: Employee,
  month: string,
  earned: Decimal,
  advance: Decimal,
  extra: Decimal,
  paid: Decimal,
  balance: Decimal,
  attendance: Attendance | null,
  company: CompanySettings,
  breakdown?: SalaryBreakdown
): Promise<void> {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 12;
  const contentWidth = pageWidth - (margin * 2);
  
  // Apply rounding to all amounts
  earned = applyRounding(earned);
  advance = applyRounding(advance);
  extra = applyRounding(extra);
  paid = applyRounding(paid);
  balance = applyRounding(balance);
  
  // Monochrome professional colors
  const black: [number, number, number] = [0, 0, 0];
  const darkGray: [number, number, number] = [40, 40, 40];
  const mediumGray: [number, number, number] = [100, 100, 100];
  const lightGray: [number, number, number] = [245, 245, 245];
  
  let y = margin;
  
  // ===== OUTER BORDER (Double line effect) =====
  doc.setDrawColor(...black);
  doc.setLineWidth(0.8);
  doc.rect(margin - 4, margin - 4, contentWidth + 8, 268);
  doc.setLineWidth(0.2);
  doc.rect(margin - 2, margin - 2, contentWidth + 4, 264);
  
  // ===== HEADER - Company Name =====
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(...black);
  doc.text(company.name.toUpperCase(), pageWidth / 2, y + 2, { align: 'center' });
  y += 7;
  
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...darkGray);
  doc.text(company.address, pageWidth / 2, y, { align: 'center' });
  y += 4;
  doc.setFontSize(8);
  doc.text(`Phone: ${company.phone}  |  Email: ${company.email}`, pageWidth / 2, y, { align: 'center' });
  y += 5;
  
  // Double line separator
  doc.setDrawColor(...black);
  doc.setLineWidth(0.6);
  doc.line(margin, y, pageWidth - margin, y);
  doc.setLineWidth(0.2);
  doc.line(margin, y + 1.2, pageWidth - margin, y + 1.2);
  y += 7;
  
  // ===== PAYSLIP TITLE =====
  const payslipTitle = company.payslipTitle || 'SALARY SLIP';
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.setTextColor(...black);
  doc.text(payslipTitle.toUpperCase(), pageWidth / 2, y, { align: 'center' });
  y += 5;
  
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text(`For the Month of ${getMonthName(month)}`, pageWidth / 2, y, { align: 'center' });
  y += 7;
  
  // ===== EMPLOYEE & ATTENDANCE INFO (Side by Side Tables) =====
  const halfWidth = (contentWidth - 4) / 2;
  
  // Employee Info Table Header (Left)
  doc.setFillColor(...lightGray);
  doc.rect(margin, y, halfWidth, 7, 'F');
  doc.setDrawColor(...black);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, halfWidth, 7);
  
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...black);
  doc.text('EMPLOYEE INFORMATION', margin + halfWidth / 2, y + 5, { align: 'center' });
  
  // Attendance Info Table Header (Right)
  const rightX = margin + halfWidth + 4;
  doc.setFillColor(...lightGray);
  doc.rect(rightX, y, halfWidth, 7, 'F');
  doc.setDrawColor(...black);
  doc.rect(rightX, y, halfWidth, 7);
  doc.text('ATTENDANCE DETAILS', rightX + halfWidth / 2, y + 5, { align: 'center' });
  
  y += 7;
  
  // Employee Details Rows
  const empDetails = [
    ['Employee Code', employee.empCode],
    ['Name', employee.name],
    ['Mobile', employee.mobile || 'N/A'],
    ['Salary Type', employee.salaryType === 'monthly' ? 'Monthly' : 'Daily Wage'],
    ['Date of Joining', employee.joinDate],
  ];
  
  // Attendance Details Rows
  const attDetails = attendance ? [
    ['Days in Month', attendance.daysInMonth.toString()],
    ['Duty Days', attendance.dutyDays.toString()],
    ['Off / Holidays', (attendance.offDays || 0).toString()],
    ['Paid Leave', (attendance.leaveDays || 0).toString()],
    ['OT Days', attendance.otDays.toString()],
    ['Absent Days', (attendance.absentDays || 0).toString()],
    ['PAYABLE DAYS', attendance.payableDays.toString()],
  ] : [
    ['Days in Month', '-'],
    ['Duty Days', '-'],
    ['Off / Holidays', '-'],
    ['Paid Leave', '-'],
    ['OT Days', '-'],
    ['Absent Days', '-'],
    ['PAYABLE DAYS', '-'],
  ];
  
  const maxInfoRows = Math.max(empDetails.length, attDetails.length);
  const infoRowHeight = 5.5;
  
  doc.setFontSize(8);
  
  for (let i = 0; i < maxInfoRows; i++) {
    const rowY = y + (i * infoRowHeight);
    
    // Employee info row
    if (i < empDetails.length) {
      doc.setDrawColor(...mediumGray);
      doc.setLineWidth(0.1);
      doc.rect(margin, rowY, halfWidth, infoRowHeight);
      
      doc.setFont('times', 'normal');
      doc.setTextColor(...mediumGray);
      doc.text(empDetails[i][0] + ':', margin + 2, rowY + 4);
      
      doc.setFont('times', 'bold');
      doc.setTextColor(...black);
      doc.text(String(empDetails[i][1]), margin + halfWidth - 3, rowY + 4, { align: 'right' });
    }
    
    // Attendance info row
    if (i < attDetails.length) {
      doc.setDrawColor(...mediumGray);
      doc.setLineWidth(0.1);
      doc.rect(rightX, rowY, halfWidth, infoRowHeight);
      
      doc.setFont('times', 'normal');
      doc.setTextColor(...mediumGray);
      doc.text(attDetails[i][0] + ':', rightX + 2, rowY + 4);
      
      // Highlight payable days
      if (attDetails[i][0] === 'PAYABLE DAYS') {
        doc.setFont('times', 'bold');
        doc.setTextColor(0, 80, 0);
      } else {
        doc.setFont('times', 'bold');
        doc.setTextColor(...black);
      }
      doc.text(attDetails[i][1], rightX + halfWidth - 3, rowY + 4, { align: 'right' });
    }
  }
  
  y += maxInfoRows * infoRowHeight + 5;
  
  // ===== EARNINGS & DEDUCTIONS TABLE =====
  const earnWidth = contentWidth * 0.55;
  const dedWidth = contentWidth * 0.45;
  
  // Table Headers
  doc.setFillColor(...lightGray);
  doc.setDrawColor(...black);
  doc.setLineWidth(0.3);
  
  // Earnings Header
  doc.rect(margin, y, earnWidth - 2, 7, 'F');
  doc.rect(margin, y, earnWidth - 2, 7);
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...black);
  doc.text('EARNINGS', margin + 3, y + 5);
  doc.text('AMOUNT', margin + earnWidth - 18, y + 5, { align: 'right' });
  
  // Deductions Header
  doc.rect(margin + earnWidth, y, dedWidth, 7, 'F');
  doc.rect(margin + earnWidth, y, dedWidth, 7);
  doc.text('DEDUCTIONS', margin + earnWidth + 3, y + 5);
  doc.text('AMOUNT', margin + contentWidth - 5, y + 5, { align: 'right' });
  
  y += 7;
  
  // Build earnings and deductions rows
  const earningsRows: [string, string][] = [];
  const deductionsRows: [string, string][] = [];
  
  if (breakdown) {
    if (breakdown.basicEarned.greaterThan(0)) {
      earningsRows.push(['Basic Salary', formatPDFAmount(applyRounding(breakdown.basicEarned))]);
    }
    if (breakdown.daEarned.greaterThan(0)) {
      earningsRows.push(['Dearness Allowance', formatPDFAmount(applyRounding(breakdown.daEarned))]);
    }
    if (breakdown.hraEarned.greaterThan(0)) {
      earningsRows.push(['House Rent Allowance', formatPDFAmount(applyRounding(breakdown.hraEarned))]);
    }
    if (breakdown.otAmount.greaterThan(0)) {
      earningsRows.push(['Overtime', formatPDFAmount(applyRounding(breakdown.otAmount))]);
    }
    if (extra.greaterThan(0)) {
      earningsRows.push(['Bonus/Incentive', formatPDFAmount(extra)]);
    }
    
    if (breakdown.epfApplicable && breakdown.pfDeduction.greaterThan(0)) {
      deductionsRows.push(['Provident Fund (EPF)', formatPDFAmount(applyRounding(breakdown.pfDeduction))]);
    }
    if (breakdown.esiApplicable && breakdown.esiDeduction.greaterThan(0)) {
      deductionsRows.push(['ESI', formatPDFAmount(applyRounding(breakdown.esiDeduction))]);
    }
    if (advance.greaterThan(0)) {
      deductionsRows.push(['Advance', formatPDFAmount(advance)]);
    }
  } else {
    if (earned.greaterThan(0)) {
      earningsRows.push(['Earned Salary', formatPDFAmount(earned)]);
    }
    if (extra.greaterThan(0)) {
      earningsRows.push(['Bonus/Incentive', formatPDFAmount(extra)]);
    }
    if (advance.greaterThan(0)) {
      deductionsRows.push(['Advance', formatPDFAmount(advance)]);
    }
  }
  
  // Ensure at least one row
  if (earningsRows.length === 0) earningsRows.push(['---', '---']);
  if (deductionsRows.length === 0) deductionsRows.push(['---', '---']);
  
  // Pad to same length
  const maxTableRows = Math.max(earningsRows.length, deductionsRows.length);
  while (earningsRows.length < maxTableRows) earningsRows.push(['', '']);
  while (deductionsRows.length < maxTableRows) deductionsRows.push(['', '']);
  
  // Draw rows
  doc.setFontSize(8);
  doc.setFont('times', 'normal');
  const rowHeight = 6;
  
  for (let i = 0; i < maxTableRows; i++) {
    const rowY = y + (i * rowHeight);
    
    // Earnings row
    doc.setDrawColor(...mediumGray);
    doc.setLineWidth(0.1);
    doc.rect(margin, rowY, earnWidth - 2, rowHeight);
    doc.setTextColor(...darkGray);
    doc.text(earningsRows[i][0], margin + 3, rowY + 4);
    doc.text(earningsRows[i][1], margin + earnWidth - 18, rowY + 4, { align: 'right' });
    
    // Deductions row
    doc.rect(margin + earnWidth, rowY, dedWidth, rowHeight);
    doc.text(deductionsRows[i][0], margin + earnWidth + 3, rowY + 4);
    doc.text(deductionsRows[i][1], margin + contentWidth - 5, rowY + 4, { align: 'right' });
  }
  
  y += maxTableRows * rowHeight;
  
  // Totals row
  const grossEarning = breakdown 
    ? applyRounding(breakdown.grossSalary.plus(extra)) 
    : applyRounding(earned.plus(extra));
  const totalDeductions = breakdown 
    ? applyRounding(breakdown.pfDeduction.plus(breakdown.esiDeduction).plus(advance))
    : advance;
  
  doc.setFillColor(235, 235, 235);
  doc.setDrawColor(...black);
  doc.setLineWidth(0.3);
  
  // Gross Earnings total
  doc.rect(margin, y, earnWidth - 2, 7, 'F');
  doc.rect(margin, y, earnWidth - 2, 7);
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...black);
  doc.text('GROSS EARNINGS', margin + 3, y + 5);
  doc.text(formatPDFAmount(grossEarning), margin + earnWidth - 18, y + 5, { align: 'right' });
  
  // Total Deductions
  doc.rect(margin + earnWidth, y, dedWidth, 7, 'F');
  doc.rect(margin + earnWidth, y, dedWidth, 7);
  doc.text('TOTAL DEDUCTIONS', margin + earnWidth + 3, y + 5);
  doc.text(formatPDFAmount(totalDeductions), margin + contentWidth - 5, y + 5, { align: 'right' });
  
  y += 11;
  
  // ===== NET SALARY BOX =====
  const netPayable = applyRounding(grossEarning.minus(totalDeductions));
  
  doc.setDrawColor(...black);
  doc.setLineWidth(0.8);
  doc.setFillColor(240, 240, 240);
  doc.rect(margin, y, contentWidth, 12, 'FD');
  
  doc.setFont('times', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...black);
  doc.text('NET SALARY PAYABLE', margin + 5, y + 8);
  doc.setFontSize(12);
  doc.text('Rs. ' + formatPDFAmount(netPayable), pageWidth - margin - 5, y + 8, { align: 'right' });
  
  y += 15;
  
  // ===== AMOUNT IN WORDS =====
  doc.setDrawColor(...mediumGray);
  doc.setLineWidth(0.3);
  doc.rect(margin, y, contentWidth, 10);
  
  doc.setFont('times', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...mediumGray);
  doc.text('Amount in Words:', margin + 2, y + 3);
  
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...black);
  const amountWords = numberToWords(netPayable.toNumber());
  doc.text(amountWords, margin + 2, y + 8);
  
  y += 13;
  
  // ===== PAYMENT STATUS ROW =====
  const thirdWidth = contentWidth / 3;
  
  // Amount Paid
  doc.setDrawColor(...mediumGray);
  doc.setLineWidth(0.2);
  doc.rect(margin, y, thirdWidth - 1, 9);
  doc.setFont('times', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...mediumGray);
  doc.text('Amount Paid', margin + 2, y + 3);
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...black);
  doc.text('Rs. ' + formatPDFAmount(paid), margin + 2, y + 7.5);
  
  // Balance Due
  doc.rect(margin + thirdWidth, y, thirdWidth - 1, 9);
  doc.setFont('times', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...mediumGray);
  doc.text('Balance Due', margin + thirdWidth + 2, y + 3);
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  if (balance.greaterThan(0)) {
    doc.setTextColor(180, 0, 0);
  } else {
    doc.setTextColor(0, 100, 0);
  }
  doc.text('Rs. ' + formatPDFAmount(balance), margin + thirdWidth + 2, y + 7.5);
  
  // Payment Status
  doc.rect(margin + thirdWidth * 2 + 1, y, thirdWidth, 9);
  doc.setFont('times', 'normal');
  doc.setFontSize(7);
  doc.setTextColor(...mediumGray);
  doc.text('Status', margin + thirdWidth * 2 + 3, y + 3);
  doc.setFont('times', 'bold');
  doc.setFontSize(9);
  if (balance.lessThanOrEqualTo(0)) {
    doc.setTextColor(0, 100, 0);
    doc.text('PAID', margin + thirdWidth * 2 + 3, y + 7.5);
  } else {
    doc.setTextColor(180, 0, 0);
    doc.text('PENDING', margin + thirdWidth * 2 + 3, y + 7.5);
  }
  
  y += 15;
  
  // ===== SIGNATURE SECTION =====
  if (company.showSignature !== false) {
    doc.setDrawColor(...mediumGray);
    doc.setLineWidth(0.2);
    
    // Employee Signature
    doc.line(margin + 5, y + 12, margin + 55, y + 12);
    doc.setFont('times', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...darkGray);
    doc.text("Employee's Signature", margin + 12, y + 17);
    
    // Date
    doc.text(`Date: ____________`, pageWidth / 2 - 15, y + 17);
    
    // Authorized Signatory
    doc.line(pageWidth - margin - 55, y + 12, pageWidth - margin - 5, y + 12);
    doc.text(company.authorizedSignatory || 'Authorized Signatory', pageWidth - margin - 45, y + 17);
  }
  
  // ===== FOOTER =====
  doc.setFont('times', 'italic');
  doc.setFontSize(7);
  doc.setTextColor(...mediumGray);
  
  const footerNote = company.footerNote || 'This is a computer-generated document.';
  doc.text(footerNote, pageWidth / 2, 272, { align: 'center' });
  
  doc.setFont('times', 'normal');
  doc.setFontSize(6);
  doc.text(`Generated: ${format(new Date(), 'dd-MMM-yyyy HH:mm')}`, pageWidth / 2, 276, { align: 'center' });
  
  // Save
  doc.save(`SalarySlip_${employee.empCode}_${month}.pdf`);
}

// Salary Register Report (Landscape with all columns and rounding)
export async function generateSalaryRegister(
  month: string,
  data: Array<{
    employee: Employee;
    breakdown?: SalaryBreakdown;
    earned: Decimal;
    advance: Decimal;
    extra: Decimal;
    paid: Decimal;
    balance: Decimal;
  }>,
  company: CompanySettings
): Promise<void> {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  
  // Header
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text(company.name.toUpperCase(), pageWidth / 2, 12, { align: 'center' });
  
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(company.address, pageWidth / 2, 18, { align: 'center' });
  
  // Divider
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(10, 22, pageWidth - 10, 22);
  
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(`SALARY REGISTER - ${getMonthName(month).toUpperCase()}`, pageWidth / 2, 28, { align: 'center' });
  
  // Build table data with rounding
  const tableData = data.map((row, idx) => {
    if (row.breakdown) {
      return [
        (idx + 1).toString(),
        row.employee.empCode,
        row.employee.name,
        formatPDFAmount(applyRounding(row.breakdown.basicMonthly)),
        formatPDFAmount(applyRounding(row.breakdown.daMonthly)),
        row.breakdown.daysInMonth.toString(),
        row.breakdown.paidDays.toString(),
        row.breakdown.otDays.toString(),
        formatPDFAmount(applyRounding(row.breakdown.basicEarned)),
        formatPDFAmount(applyRounding(row.breakdown.daEarned)),
        formatPDFAmount(applyRounding(row.breakdown.hraEarned)),
        formatPDFAmount(applyRounding(row.breakdown.otAmount)),
        formatPDFAmount(applyRounding(row.breakdown.grossSalary)),
        formatPDFAmount(applyRounding(row.breakdown.pfDeduction)),
        formatPDFAmount(applyRounding(row.breakdown.esiDeduction)),
        formatPDFAmount(applyRounding(row.breakdown.totalDeduction.plus(row.advance))),
        formatPDFAmount(applyRounding(row.breakdown.netSalary.minus(row.advance))),
      ];
    } else {
      return [
        (idx + 1).toString(),
        row.employee.empCode,
        row.employee.name,
        '-', '-',
        '-', '-', '-',
        formatPDFAmount(applyRounding(row.earned)),
        '-', '-', '-',
        formatPDFAmount(applyRounding(row.earned)),
        '-', '-',
        formatPDFAmount(applyRounding(row.advance)),
        formatPDFAmount(applyRounding(row.earned.minus(row.advance))),
      ];
    }
  });
  
  // Add totals with rounding
  const totals = data.reduce(
    (acc, row) => {
      if (row.breakdown) {
        return {
          basicEarned: acc.basicEarned.plus(row.breakdown.basicEarned),
          daEarned: acc.daEarned.plus(row.breakdown.daEarned),
          hraEarned: acc.hraEarned.plus(row.breakdown.hraEarned),
          otAmount: acc.otAmount.plus(row.breakdown.otAmount),
          gross: acc.gross.plus(row.breakdown.grossSalary),
          pf: acc.pf.plus(row.breakdown.pfDeduction),
          esi: acc.esi.plus(row.breakdown.esiDeduction),
          totalDed: acc.totalDed.plus(row.breakdown.totalDeduction).plus(row.advance),
          net: acc.net.plus(row.breakdown.netSalary.minus(row.advance)),
        };
      }
      return {
        ...acc,
        basicEarned: acc.basicEarned.plus(row.earned),
        gross: acc.gross.plus(row.earned),
        totalDed: acc.totalDed.plus(row.advance),
        net: acc.net.plus(row.earned.minus(row.advance)),
      };
    },
    {
      basicEarned: new Decimal(0),
      daEarned: new Decimal(0),
      hraEarned: new Decimal(0),
      otAmount: new Decimal(0),
      gross: new Decimal(0),
      pf: new Decimal(0),
      esi: new Decimal(0),
      totalDed: new Decimal(0),
      net: new Decimal(0),
    }
  );
  
  tableData.push([
    '', '', 
    { content: 'TOTAL', styles: { fontStyle: 'bold' } } as unknown as string,
    '', '', '', '', '',
    { content: formatPDFAmount(applyRounding(totals.basicEarned)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.daEarned)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.hraEarned)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.otAmount)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.gross)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.pf)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.esi)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.totalDed)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.net)), styles: { fontStyle: 'bold' } } as unknown as string,
  ]);
  
  autoTable(doc, {
    startY: 34,
    head: [['#', 'Code', 'Name', 'M.Basic', 'M.DA', 'Days', 'Paid', 'OT', 'Basic', 'DA', 'HRA', 'OT Amt', 'Gross', 'PF', 'ESI', 'Tot.Ded', 'Net']],
    body: tableData,
    theme: 'plain',
    headStyles: { 
      fillColor: [240, 240, 240],
      textColor: [0, 0, 0],
      fontSize: 7,
      font: 'times',
      fontStyle: 'bold',
      halign: 'center',
      lineWidth: 0.2,
      lineColor: [0, 0, 0],
    },
    styles: { 
      fontSize: 7,
      font: 'times',
      cellPadding: 1.5,
      textColor: [60, 60, 60],
      lineWidth: 0.1,
      lineColor: [180, 180, 180],
    },
    columnStyles: {
      0: { cellWidth: 8, halign: 'center' },
      1: { cellWidth: 15 },
      2: { cellWidth: 30 },
      3: { cellWidth: 16, halign: 'right' },
      4: { cellWidth: 14, halign: 'right' },
      5: { cellWidth: 10, halign: 'center' },
      6: { cellWidth: 10, halign: 'center' },
      7: { cellWidth: 8, halign: 'center' },
      8: { cellWidth: 18, halign: 'right' },
      9: { cellWidth: 16, halign: 'right' },
      10: { cellWidth: 16, halign: 'right' },
      11: { cellWidth: 14, halign: 'right' },
      12: { cellWidth: 18, halign: 'right' },
      13: { cellWidth: 14, halign: 'right' },
      14: { cellWidth: 14, halign: 'right' },
      15: { cellWidth: 16, halign: 'right' },
      16: { cellWidth: 18, halign: 'right' },
    },
  });
  
  // Signature section
  const finalY = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 15;
  
  doc.setTextColor(100, 100, 100);
  doc.setFontSize(8);
  doc.setFont('times', 'normal');
  
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.2);
  
  doc.line(30, finalY + 12, 80, finalY + 12);
  doc.text('Prepared By', 55, finalY + 18, { align: 'center' });
  
  doc.line(120, finalY + 12, 170, finalY + 12);
  doc.text('Checked By', 145, finalY + 18, { align: 'center' });
  
  doc.line(210, finalY + 12, 270, finalY + 12);
  doc.text(company.authorizedSignatory || 'Authorized Signatory', 240, finalY + 18, { align: 'center' });
  
  // Footer
  doc.setFontSize(7);
  doc.setTextColor(150, 150, 150);
  doc.text(
    `Generated on ${format(new Date(), 'dd-MMM-yyyy HH:mm')} | ${company.name}`,
    pageWidth / 2,
    pageHeight - 8,
    { align: 'center' }
  );
  
  doc.save(`SalaryRegister_${month}.pdf`);
}

export async function generateMonthlyRegister(
  month: string,
  data: Array<{
    employee: Employee;
    earned: Decimal;
    advance: Decimal;
    extra: Decimal;
    paid: Decimal;
    balance: Decimal;
  }>,
  company: CompanySettings
): Promise<void> {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  
  // Header
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text(company.name.toUpperCase(), pageWidth / 2, 12, { align: 'center' });
  
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(company.address, pageWidth / 2, 18, { align: 'center' });
  
  // Divider
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(10, 22, pageWidth - 10, 22);
  
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(`MONTHLY SALARY REGISTER - ${getMonthName(month).toUpperCase()}`, pageWidth / 2, 28, { align: 'center' });
  
  // Table with rounding
  const tableData = data.map((row, idx) => [
    (idx + 1).toString(),
    row.employee.empCode,
    row.employee.name,
    row.employee.salaryType === 'monthly' ? 'Monthly' : 'Daily',
    formatPDFAmount(applyRounding(row.earned)),
    formatPDFAmount(applyRounding(row.extra)),
    formatPDFAmount(applyRounding(row.advance)),
    formatPDFAmount(applyRounding(row.paid)),
    formatPDFAmount(applyRounding(row.balance)),
  ]);
  
  // Add totals row with rounding
  const totals = data.reduce(
    (acc, row) => ({
      earned: acc.earned.plus(row.earned),
      extra: acc.extra.plus(row.extra),
      advance: acc.advance.plus(row.advance),
      paid: acc.paid.plus(row.paid),
      balance: acc.balance.plus(row.balance),
    }),
    {
      earned: new Decimal(0),
      extra: new Decimal(0),
      advance: new Decimal(0),
      paid: new Decimal(0),
      balance: new Decimal(0),
    }
  );
  
  tableData.push([
    '',
    '',
    { content: 'GRAND TOTAL', styles: { fontStyle: 'bold' } } as unknown as string,
    '',
    { content: formatPDFAmount(applyRounding(totals.earned)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.extra)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.advance)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.paid)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.balance)), styles: { fontStyle: 'bold' } } as unknown as string,
  ]);
  
  autoTable(doc, {
    startY: 36,
    head: [['S.No', 'Emp Code', 'Employee Name', 'Type', 'Earned (Rs.)', 'Extra (Rs.)', 'Advance (Rs.)', 'Paid (Rs.)', 'Balance (Rs.)']],
    body: tableData,
    theme: 'plain',
    headStyles: { 
      fillColor: [240, 240, 240],
      textColor: [0, 0, 0],
      fontSize: 9,
      font: 'times',
      fontStyle: 'bold',
      lineWidth: 0.2,
      lineColor: [0, 0, 0],
    },
    styles: { 
      fontSize: 9,
      font: 'times',
      textColor: [60, 60, 60],
      lineWidth: 0.1,
      lineColor: [180, 180, 180],
    },
    columnStyles: {
      0: { cellWidth: 15, halign: 'center' },
      1: { cellWidth: 25 },
      2: { cellWidth: 50 },
      3: { cellWidth: 25, halign: 'center' },
      4: { cellWidth: 30, halign: 'right' },
      5: { cellWidth: 30, halign: 'right' },
      6: { cellWidth: 30, halign: 'right' },
      7: { cellWidth: 30, halign: 'right' },
      8: { cellWidth: 30, halign: 'right' },
    },
  });
  
  // Signature section at bottom
  const finalY = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  
  doc.setTextColor(100, 100, 100);
  doc.setFontSize(9);
  doc.setFont('times', 'normal');
  
  doc.setDrawColor(150, 150, 150);
  doc.setLineWidth(0.2);
  
  doc.line(30, finalY + 15, 90, finalY + 15);
  doc.text('Prepared By', 60, finalY + 22, { align: 'center' });
  
  doc.line(130, finalY + 15, 190, finalY + 15);
  doc.text('Checked By', 160, finalY + 22, { align: 'center' });
  
  doc.line(230, finalY + 15, 290, finalY + 15);
  doc.text(company.authorizedSignatory || 'Authorized Signatory', 260, finalY + 22, { align: 'center' });
  
  // Footer
  doc.setFontSize(8);
  doc.setTextColor(150, 150, 150);
  doc.text(
    `Generated on ${format(new Date(), 'dd-MMM-yyyy HH:mm')} | ${company.name}`,
    pageWidth / 2,
    pageHeight - 10,
    { align: 'center' }
  );
  
  doc.save(`MonthlyRegister_${month}.pdf`);
}

export async function generatePaymentRegister(
  payments: Array<{
    id: string;
    empId: string;
    paymentDate: string;
    salaryMonth: string;
    type: string;
    amount: string;
    remark: string;
  }>,
  employees: Map<string, Employee>,
  company: CompanySettings,
  title: string = 'Payment Register'
): Promise<void> {
  const doc = new jsPDF('l', 'mm', 'a4');
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  
  // Header
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text(company.name.toUpperCase(), pageWidth / 2, 12, { align: 'center' });
  
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(company.address, pageWidth / 2, 18, { align: 'center' });
  
  // Divider
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(10, 22, pageWidth - 10, 22);
  
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(title.toUpperCase(), pageWidth / 2, 28, { align: 'center' });
  
  // Table
  const tableData = payments.map((payment, idx) => {
    const emp = employees.get(payment.empId);
    return [
      (idx + 1).toString(),
      format(new Date(payment.paymentDate), 'dd/MM/yyyy'),
      emp?.empCode || '',
      emp?.name || '',
      getMonthName(payment.salaryMonth),
      payment.type.charAt(0).toUpperCase() + payment.type.slice(1),
      formatPDFAmount(applyRounding(new Decimal(payment.amount))),
      payment.remark || '-',
    ];
  });
  
  // Add totals
  const total = payments.reduce((sum, p) => sum.plus(new Decimal(p.amount)), new Decimal(0));
  tableData.push([
    '',
    '',
    '',
    { content: 'GRAND TOTAL', styles: { fontStyle: 'bold' } } as unknown as string,
    '',
    '',
    { content: formatPDFAmount(applyRounding(total)), styles: { fontStyle: 'bold' } } as unknown as string,
    ''
  ]);
  
  autoTable(doc, {
    startY: 36,
    head: [['S.No', 'Date', 'Emp Code', 'Employee Name', 'Salary Month', 'Type', 'Amount (Rs.)', 'Remark']],
    body: tableData,
    theme: 'plain',
    headStyles: { 
      fillColor: [240, 240, 240],
      textColor: [0, 0, 0],
      fontSize: 9,
      font: 'times',
      fontStyle: 'bold',
      lineWidth: 0.2,
      lineColor: [0, 0, 0],
    },
    styles: { 
      fontSize: 9,
      font: 'times',
      textColor: [60, 60, 60],
      lineWidth: 0.1,
      lineColor: [180, 180, 180],
    },
  });
  
  // Signature section
  const finalY = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 20;
  
  doc.setTextColor(100, 100, 100);
  doc.setFontSize(9);
  doc.setFont('times', 'normal');
  doc.setDrawColor(150, 150, 150);
  
  doc.line(230, finalY + 15, 290, finalY + 15);
  doc.text(company.authorizedSignatory || 'Authorized Signatory', 260, finalY + 22, { align: 'center' });
  
  // Footer
  doc.setFontSize(8);
  doc.text(
    `Generated on ${format(new Date(), 'dd-MMM-yyyy HH:mm')} | ${company.name}`,
    pageWidth / 2,
    pageHeight - 10,
    { align: 'center' }
  );
  
  doc.save(`${title.replace(/\s+/g, '_')}_${format(new Date(), 'yyyyMMdd')}.pdf`);
}

export async function generateDepartmentReport(
  departmentName: string,
  data: Array<{
    employee: Employee;
    earned: Decimal;
    paid: Decimal;
    balance: Decimal;
  }>,
  month: string,
  company: CompanySettings
): Promise<void> {
  const doc = new jsPDF();
  const pageWidth = doc.internal.pageSize.getWidth();
  
  // Header
  doc.setFont('times', 'bold');
  doc.setFontSize(16);
  doc.setTextColor(0, 0, 0);
  doc.text(company.name.toUpperCase(), pageWidth / 2, 15, { align: 'center' });
  
  doc.setFont('times', 'normal');
  doc.setFontSize(9);
  doc.text(company.address, pageWidth / 2, 22, { align: 'center' });
  
  // Divider
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(0.5);
  doc.line(15, 26, pageWidth - 15, 26);
  
  doc.setFont('times', 'bold');
  doc.setFontSize(12);
  doc.text(`DEPARTMENT SALARY REPORT - ${departmentName.toUpperCase()}`, pageWidth / 2, 34, { align: 'center' });
  
  doc.setFont('times', 'normal');
  doc.setFontSize(10);
  doc.text(`Period: ${getMonthName(month)}`, pageWidth / 2, 41, { align: 'center' });
  
  // Table with rounding
  const tableData = data.map((row, idx) => [
    (idx + 1).toString(),
    row.employee.empCode,
    row.employee.name,
    formatPDFAmount(applyRounding(row.earned)),
    formatPDFAmount(applyRounding(row.paid)),
    formatPDFAmount(applyRounding(row.balance)),
  ]);
  
  // Totals
  const totals = data.reduce(
    (acc, row) => ({
      earned: acc.earned.plus(row.earned),
      paid: acc.paid.plus(row.paid),
      balance: acc.balance.plus(row.balance),
    }),
    { earned: new Decimal(0), paid: new Decimal(0), balance: new Decimal(0) }
  );
  
  tableData.push([
    '',
    '',
    { content: 'GRAND TOTAL', styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.earned)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.paid)), styles: { fontStyle: 'bold' } } as unknown as string,
    { content: formatPDFAmount(applyRounding(totals.balance)), styles: { fontStyle: 'bold' } } as unknown as string,
  ]);
  
  autoTable(doc, {
    startY: 48,
    head: [['S.No', 'Emp Code', 'Employee Name', 'Earned (Rs.)', 'Paid (Rs.)', 'Balance (Rs.)']],
    body: tableData,
    theme: 'plain',
    headStyles: { 
      fillColor: [240, 240, 240],
      textColor: [0, 0, 0],
      font: 'times',
      fontStyle: 'bold',
      lineWidth: 0.2,
      lineColor: [0, 0, 0],
    },
    styles: {
      font: 'times',
      textColor: [60, 60, 60],
      lineWidth: 0.1,
      lineColor: [180, 180, 180],
    }
  });
  
  // Signature
  const finalY = (doc as typeof doc & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 25;
  
  doc.setTextColor(100, 100, 100);
  doc.setFontSize(9);
  doc.setFont('times', 'normal');
  doc.setDrawColor(150, 150, 150);
  
  doc.line(130, finalY + 15, 190, finalY + 15);
  doc.text(company.authorizedSignatory || 'Authorized Signatory', 160, finalY + 22, { align: 'center' });
  
  // Footer
  doc.setFontSize(8);
  doc.text(`Generated on: ${format(new Date(), 'dd-MMM-yyyy HH:mm')} | ${company.name}`, pageWidth / 2, 285, { align: 'center' });
  
  doc.save(`DeptReport_${departmentName}_${month}.pdf`);
}

// Generate Advance Register Report
export async function generateAdvanceRegister(
  payments: Array<{
    id: string;
    empId: string;
    paymentDate: string;
    salaryMonth: string;
    type: string;
    amount: string;
    remark: string;
  }>,
  employees: Map<string, Employee>,
  company: CompanySettings
): Promise<void> {
  const advancePayments = payments.filter(p => p.type === 'advance');
  return generatePaymentRegister(advancePayments, employees, company, 'Advance Register');
}
