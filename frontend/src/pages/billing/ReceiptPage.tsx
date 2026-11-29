import { Link, useNavigate, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { ArrowLeft, Printer } from 'lucide-react'
import { api } from '@/lib/api'
import { bahtText, dayjs, fmtDate, fmtMoney } from '@/lib/format'
import type { Receipt } from '@/lib/types'
import { Button, EmptyState, Logo, Spinner } from '@/components/ui'

/**
 * Printable receipt (ใบเสร็จรับเงิน). Always black on white, like paper, even in dark mode.
 * "Print / save as PDF" uses the browser's print dialog; the page is laid out for A5.
 */
export function ReceiptPage() {
  const id = Number(useParams().id)
  const navigate = useNavigate()
  const { data: r, isLoading, isError } = useQuery({
    queryKey: ['receipt', id],
    queryFn: () => api.get<Receipt>(`/payments/${id}/receipt`).then((res) => res.data),
  })

  if (isLoading) return <Spinner />
  if (isError || !r) return <EmptyState title="ไม่พบใบเสร็จ" action={<Link to="/billing" className="text-brand-600 hover:underline">กลับไปหน้ารับชำระเงิน</Link>} />

  const p = r.patient
  return (
    <>
      <div className="mx-auto mb-4 flex max-w-[40rem] flex-wrap items-center justify-between gap-2 print:hidden">
        <button onClick={() => navigate(-1)} className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-600">
          <ArrowLeft className="size-4" /> ย้อนกลับ
        </button>
        <div className="flex gap-2">
          <Link to={`/billing/patients/${p.id}`}>
            <Button variant="secondary">ข้อมูลการเงินคนไข้</Button>
          </Link>
          <Button onClick={() => window.print()}>
            <Printer className="size-4" /> พิมพ์ / บันทึก PDF
          </Button>
        </div>
      </div>

      <article className="num mx-auto max-w-[40rem] rounded-lg border border-slate-200 bg-white p-6 text-[0.95rem] text-slate-900 shadow-sm print:text-[10.5pt] sm:p-9 dark:border-slate-700 print:max-w-none print:rounded-none print:border-0 print:p-0 print:shadow-none">
        {/* Clinic */}
        <header className="flex items-start justify-between gap-4 border-b-2 border-slate-900 pb-4">
          <div className="flex items-start gap-3">
            <span className="grid size-11 shrink-0 place-items-center rounded-md bg-[#1f3a68] text-white print:bg-[#1f3a68]">
              <Logo className="size-6" />
            </span>
            <div className="leading-snug">
              <p className="text-lg font-semibold">{r.clinic.name}</p>
              <p className="text-sm text-slate-600">{r.clinic.address}</p>
              <p className="text-sm text-slate-600">
                โทร {r.clinic.phone} · เลขประจำตัวผู้เสียภาษี {r.clinic.taxId}
              </p>
            </div>
          </div>
        </header>

        <div className="mt-5 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">ใบเสร็จรับเงิน</h1>
            <p className="text-sm text-slate-500">RECEIPT</p>
          </div>
          <dl className="grid grid-cols-[auto_auto] gap-x-3 text-sm">
            <dt className="text-slate-500">เลขที่</dt>
            <dd className="font-mono font-semibold">{r.receiptNo}</dd>
            <dt className="text-slate-500">วันที่</dt>
            <dd>{dayjs(r.paidAt).format('D MMMM BBBB HH:mm')} น.</dd>
          </dl>
        </div>

        {/* Patient */}
        <section className="mt-5 rounded-md print:mt-3 bg-slate-50 px-4 py-3 print:border print:border-slate-300 print:bg-white">
          <p className="text-sm text-slate-500">ได้รับเงินจาก</p>
          <p className="font-semibold">
            คุณ{p.firstName} {p.lastName} <span className="font-mono text-sm font-normal text-slate-600">({p.hn})</span>
          </p>
          {p.address && <p className="text-sm text-slate-600">{p.address}</p>}
        </section>

        {/* Items */}
        <table className="mt-5 w-full print:mt-3">
          <thead>
            <tr className="border-y border-slate-300 text-left text-sm text-slate-600">
              <th className="w-10 py-2 font-medium">ลำดับ</th>
              <th className="py-2 font-medium">รายการ</th>
              <th className="py-2 text-right font-medium">จำนวนเงิน (บาท)</th>
            </tr>
          </thead>
          <tbody>
            {r.items.map((it, i) => (
              <tr key={i} className="border-b border-slate-200 align-top">
                <td className="py-2 text-slate-500">{i + 1}</td>
                <td className="py-2">
                  {it.description}
                  <span className="block text-sm text-slate-500">ครบกำหนด {fmtDate(it.dueDate)}</span>
                </td>
                <td className="py-2 text-right">{fmtMoney(it.amount)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr>
              <td />
              <td className="pt-3 text-right font-semibold">รวมทั้งสิ้น</td>
              <td className="pt-3 text-right text-lg font-semibold">{fmtMoney(r.total)}</td>
            </tr>
          </tfoot>
        </table>
        <p className="mt-2 rounded-md bg-slate-100 px-3 py-2 text-center font-medium print:bg-white print:ring-1 print:ring-slate-300">({bahtText(r.total)})</p>

        <dl className="mt-5 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          <dt className="text-slate-500">ชำระโดย</dt>
          <dd>{r.methodLabel}</dd>
          {r.note && (
            <>
              <dt className="text-slate-500">หมายเหตุ</dt>
              <dd className="[overflow-wrap:anywhere]">{r.note}</dd>
            </>
          )}
          <dt className="text-slate-500">ยอดคงค้างหลังชำระ</dt>
          <dd>{r.outstandingAfter > 0 ? `${fmtMoney(r.outstandingAfter)} บาท` : 'ไม่มียอดค้างชำระ'}</dd>
        </dl>

        {/* Signature */}
        <div className="mt-12 flex justify-end print:mt-8">
          <div className="w-56 text-center text-sm">
            <div className="border-b border-dotted border-slate-400 pb-1">{r.receivedBy ?? ''}</div>
            <p className="mt-1 text-slate-500">ผู้รับเงิน</p>
          </div>
        </div>
      </article>
    </>
  )
}
