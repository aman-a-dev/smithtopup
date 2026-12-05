// "use client";

// import {
//   Dialog,
//   DialogContent,
//   DialogDescription,
//   DialogHeader,
//   DialogTitle,
// } from "@/components/ui/dialog";
// import type { AdminOrder } from "@/actions/admin";
// import {
//   formatOrderStatus,
//   formatPaymentStatus,
//   orderStatusClass,
//   paymentStatusClass,
// } from "@/lib/order-status";
// import { formatPrice } from "@/lib/utils";
// import { cn } from "@/lib/utils";

// function Pill({
//   className,
//   children,
// }: {
//   className: string;
//   children: React.ReactNode;
// }) {
//   return (
//     <span
//       className={cn(
//         "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
//         className,
//       )}
//     >
//       {children}
//     </span>
//   );
// }

// export function OrderDetailsDialog({
//   order,
//   open,
//   onOpenChange,
// }: {
//   order: AdminOrder | null;
//   open: boolean;
//   onOpenChange: (open: boolean) => void;
// }) {
//   if (!order) return null;

//   return (
//     <Dialog open={open} onOpenChange={onOpenChange}>
//       <DialogContent className="sm:max-w-xl">
//         <DialogHeader>
//           <DialogTitle className="font-mono text-sm">
//             {order.reference}
//           </DialogTitle>
//           <DialogDescription>
//             Placed {new Date(order.createdAt).toLocaleString()}
//           </DialogDescription>
//         </DialogHeader>

//         <div className="space-y-5">
//           {/* status row */}
//           <div className="flex flex-wrap items-center gap-2">
//             <Pill className={orderStatusClass(order.status)}>
//               {formatOrderStatus(order.status)}
//             </Pill>
//             {order.payment ? (
//               <Pill className={paymentStatusClass(order.payment.status)}>
//                 Payment: {formatPaymentStatus(order.payment.status)}
//               </Pill>
//             ) : (
//               <Pill className="bg-muted text-muted-foreground">
//                 No payment
//               </Pill>
//             )}
//           </div>

//           {/* totals */}
//           <div className="rounded-xl border bg-muted/30 p-3 text-sm">
//             <div className="flex justify-between">
//               <span className="text-muted-foreground">Order total</span>
//               <span className="font-medium tabular-nums">
//                 {formatPrice(order.totalAmountEtb)}
//               </span>
//             </div>
//             {order.payment ? (
//               <div className="mt-1 flex justify-between">
//                 <span className="text-muted-foreground">Paid amount</span>
//                 <span className="font-medium tabular-nums">
//                   {formatPrice(order.payment.amountEtb)}
//                 </span>
//               </div>
//             ) : null}
//           </div>

//           {/* customer */}
//           <div className="space-y-2">
//             <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
//               Customer
//             </h4>
//             <div className="flex items-start justify-between gap-3 text-sm">
//               <div className="flex min-w-0 flex-col">
//                 <span className="truncate font-medium">
//                   {order.user.name ?? "Unnamed user"}
//                 </span>
//                 {order.user.username ? (
//                   <span className="truncate text-xs text-muted-foreground">
//                     @{order.user.username}
//                   </span>
//                 ) : null}
//               </div>
//               <span className="shrink-0 font-mono text-xs text-muted-foreground">
//                 TG: {order.user.telegramId}
//               </span>
//             </div>
//           </div>

//           {/* items */}
//           <div className="space-y-2">
//             <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
//               Items ({order.items.length})
//             </h4>
//             <ul className="divide-y overflow-hidden rounded-xl border bg-card">
//               {order.items.map((item) => (
//                 <li
//                   key={item.id}
//                   className="flex items-start justify-between gap-3 p-3 text-sm"
//                 >
//                   <div className="min-w-0 flex-1">
//                     <div className="truncate font-medium">
//                       {item.productName}
//                     </div>
//                     <div className="text-xs text-muted-foreground">
//                       {item.quantity} × {formatPrice(item.unitPriceEtb)}
//                       {item.providerStatus ? (
//                         <> · Provider: {item.providerStatus}</>
//                       ) : null}
//                     </div>
//                   </div>
//                   <span className="shrink-0 font-medium tabular-nums">
//                     {formatPrice(item.quantity * item.unitPriceEtb)}
//                   </span>
//                 </li>
//               ))}
//             </ul>
//           </div>

//           {order.payment?.verifiedAt ? (
//             <p className="text-xs text-muted-foreground">
//               Payment verified{" "}
//               {new Date(order.payment.verifiedAt).toLocaleString()}
//             </p>
//           ) : null}
//         </div>
//       </DialogContent>
//     </Dialog>
//   );
// }
"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AdminOrder, AdminOrderItem } from "@/actions/admin";
import {
  formatOrderStatus,
  formatPaymentStatus,
  orderStatusClass,
  paymentStatusClass,
} from "@/lib/order-status";
import { cn, formatPrice } from "@/lib/utils";

function Pill({
  className,
  children,
}: {
  className: string;
  children: React.ReactNode;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium",
        className,
      )}
    >
      {children}
    </span>
  );
}

function formatUsd(value: number | null): string {
  if (value === null) return "—";
  return `$${Number(value).toFixed(6)}`;
}

function RequirementsTable({ requirements }: { requirements: unknown }) {
  if (!requirements || typeof requirements !== "object") return null;
  const entries = Object.entries(requirements as Record<string, unknown>);
  if (entries.length === 0) return null;

  return (
    <div className="mt-1 overflow-hidden rounded-lg border bg-background">
      <table className="w-full text-xs">
        <tbody>
          {entries.map(([key, value]) => (
            <tr key={key} className="border-b last:border-0">
              <td className="px-2 py-1.5 font-mono text-muted-foreground">
                {key}
              </td>
              <td className="px-2 py-1.5 text-right font-medium break-all">
                {typeof value === "object"
                  ? JSON.stringify(value)
                  : String(value)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function OrderItemBlock({ item }: { item: AdminOrderItem }) {
  return (
    <li className="space-y-3 border-b p-3 last:border-0">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <div className="truncate font-medium">{item.productName}</div>
          <div className="text-xs text-muted-foreground">
            {item.bigCategoryName} / {item.categoryName}
          </div>
        </div>
        <span className="shrink-0 font-medium tabular-nums">
          {formatPrice(Number(item.unitPriceEtb) * item.quantity)}
        </span>
      </div>

      {/* Quantity + unit price */}
      <div className="grid grid-cols-2 gap-2 text-xs">
        <div className="flex justify-between gap-2">
          <span className="text-muted-foreground">Quantity</span>
          <span className="font-medium tabular-nums">{item.quantity}</span>
        </div>
        <div className="flex justify-between gap-2">
          <span className="text-muted-foreground">Unit (ETB)</span>
          <span className="font-medium tabular-nums">
            {formatPrice(Number(item.unitPriceEtb))}
          </span>
        </div>
      </div>

      {/* Player info */}
      {(item.playerId || item.serverId || item.playerName || item.playerRegion) && (
        <div className="space-y-1 rounded-lg border bg-muted/30 p-2">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Player
          </p>
          <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
            {item.playerName ? (
              <>
                <span className="text-muted-foreground">Name</span>
                <span className="truncate text-right font-medium">
                  {item.playerName}
                </span>
              </>
            ) : null}
            {item.playerId ? (
              <>
                <span className="text-muted-foreground">Player ID</span>
                <span className="truncate text-right font-mono">
                  {item.playerId}
                </span>
              </>
            ) : null}
            {item.serverId ? (
              <>
                <span className="text-muted-foreground">Server</span>
                <span className="truncate text-right font-mono">
                  {item.serverId}
                </span>
              </>
            ) : null}
            {item.playerRegion ? (
              <>
                <span className="text-muted-foreground">Region</span>
                <span className="truncate text-right">{item.playerRegion}</span>
              </>
            ) : null}
          </div>
          {item.requirements ? (
            <RequirementsTable requirements={item.requirements} />
          ) : null}
        </div>
      )}

      {/* Provider info */}
      <div className="space-y-1 rounded-lg border bg-muted/30 p-2">
        <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          Provider
        </p>
        <div className="grid grid-cols-2 gap-x-3 gap-y-1 text-xs">
          <span className="text-muted-foreground">Status</span>
          <span className="text-right font-medium">
            {item.providerStatus ?? "—"}
          </span>
          <span className="text-muted-foreground">Order ID</span>
          <span className="truncate text-right font-mono">
            {item.providerOrderId ?? "—"}
          </span>
          <span className="text-muted-foreground">Expected unit</span>
          <span className="text-right tabular-nums">
            {formatUsd(item.expectedUnitPriceUsd)}
          </span>
          <span className="text-muted-foreground">Charged unit</span>
          <span className="text-right tabular-nums">
            {formatUsd(item.providerUnitPriceUsd)}
          </span>
          <span className="text-muted-foreground">Charged total</span>
          <span className="text-right tabular-nums">
            {formatUsd(item.providerChargedUsd)}
          </span>
          {item.lastPolledAt ? (
            <>
              <span className="text-muted-foreground">Last polled</span>
              <span className="text-right">
                {new Date(item.lastPolledAt).toLocaleString()}
              </span>
            </>
          ) : null}
        </div>
      </div>

      {/* Sub transactions */}
      {item.subTransactions.length > 0 ? (
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Sub-transactions ({item.subTransactions.length})
          </p>
          <ul className="overflow-hidden rounded-lg border">
            {item.subTransactions.map((sub) => (
              <li
                key={sub.id}
                className="flex items-center justify-between gap-2 border-b px-2 py-1.5 text-xs last:border-0"
              >
                <span className="font-mono text-muted-foreground">
                  #{sub.unitIndex}
                </span>
                <span className="flex-1 truncate">
                  {sub.playerName ?? sub.playerId ?? "—"}
                </span>
                <span className="tabular-nums text-muted-foreground">
                  {formatUsd(Number(sub.amountUsd))}
                </span>
                <span className="font-medium">{sub.status}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Vouchers */}
      {item.vouchers.length > 0 ? (
        <div className="space-y-1">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
            Vouchers ({item.vouchers.length})
          </p>
          <ul className="overflow-hidden rounded-lg border">
            {item.vouchers.map((v) => (
              <li
                key={v.id}
                className="flex items-center justify-between gap-2 border-b px-2 py-1.5 text-xs last:border-0"
              >
                <span className="font-mono font-medium">{v.code}</span>
                {v.serialNumber ? (
                  <span className="text-muted-foreground">
                    SN: {v.serialNumber}
                  </span>
                ) : null}
                {v.expiryDate ? (
                  <span className="text-muted-foreground">
                    exp {new Date(v.expiryDate).toLocaleDateString()}
                  </span>
                ) : null}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {/* Raw provider response */}
      {item.providerResponse ? (
        <details className="rounded-lg border bg-muted/30">
          <summary className="cursor-pointer p-2 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground select-none">
            Raw provider response
          </summary>
          <pre className="max-h-48 overflow-auto p-2 text-[10px] leading-relaxed whitespace-pre-wrap">
            {JSON.stringify(item.providerResponse, null, 2)}
          </pre>
        </details>
      ) : null}
    </li>
  );
}

export function OrderDetailsDialog({
  order,
  open,
  onOpenChange,
}: {
  order: AdminOrder | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  if (!order) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle className="font-mono text-sm">
            {order.reference}
          </DialogTitle>
          <DialogDescription>
            Placed {new Date(order.createdAt).toLocaleString()}
          </DialogDescription>
        </DialogHeader>

        <div className="max-h-[75vh] space-y-5 overflow-y-auto pr-1">
          {/* status row */}
          <div className="flex flex-wrap items-center gap-2">
            <Pill className={orderStatusClass(order.status)}>
              {formatOrderStatus(order.status)}
            </Pill>
            {order.payment ? (
              <Pill className={paymentStatusClass(order.payment.status)}>
                Payment: {formatPaymentStatus(order.payment.status)}
              </Pill>
            ) : (
              <Pill className="bg-muted text-muted-foreground">No payment</Pill>
            )}
          </div>

          {/* totals */}
          <div className="rounded-xl border bg-muted/30 p-3 text-sm">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Order total</span>
              <span className="font-medium tabular-nums">
                {formatPrice(Number(order.totalAmountEtb))}
              </span>
            </div>
            {order.payment ? (
              <div className="mt-1 flex justify-between">
                <span className="text-muted-foreground">Paid amount</span>
                <span className="font-medium tabular-nums">
                  {formatPrice(Number(order.payment.amountEtb))}
                </span>
              </div>
            ) : null}
          </div>

          {/* customer */}
          <div className="space-y-2">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Customer
            </h4>
            <div className="flex items-start justify-between gap-3 text-sm">
              <div className="flex min-w-0 flex-col">
                <span className="truncate font-medium">
                  {order.user.name ?? "Unnamed user"}
                </span>
                {order.user.username ? (
                  <span className="truncate text-xs text-muted-foreground">
                    @{order.user.username}
                  </span>
                ) : null}
              </div>
              <span className="shrink-0 font-mono text-xs text-muted-foreground">
                TG: {order.user.telegramId}
              </span>
            </div>
          </div>

          {/* items */}
          <div className="space-y-2">
            <h4 className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Items ({order.items.length})
            </h4>
            <ul className="divide-y overflow-hidden rounded-xl border bg-card">
              {order.items.map((item) => (
                <OrderItemBlock key={item.id} item={item} />
              ))}
            </ul>
          </div>

          {order.payment?.verifiedAt ? (
            <p className="text-xs text-muted-foreground">
              Payment verified{" "}
              {new Date(order.payment.verifiedAt).toLocaleString()}
            </p>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}