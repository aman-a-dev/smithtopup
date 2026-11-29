// "use client";

// import { useEffect, useState, useTransition } from "react";
// import { IconMinus, IconPlus, IconShieldCheck } from "@tabler/icons-react";

// import { Button } from "@/components/ui/button";
// import { Input } from "@/components/ui/input";
// import { Spinner } from "@/components/ui/spinner";
// import { Skeleton } from "@/components/ui/skeleton";
// import { Separator } from "@/components/ui/separator";
// import {
//   getProductRequirements,
//   validatePlayerForProduct,
//   type ProductRequirement,
// } from "@/actions/user";
// import { formatPrice, type Serialized } from "@/lib/utils";
// import type { ProductModel } from "@/generated/prisma/models";

// type Product = Serialized<ProductModel>;

// export interface VerifiedPlayer {
//   player: { id: string; name: string; region: string | null };
//   quantity: number;
//   requirements: Record<string, string>;
// }

// interface VerificationFormProps {
//   product: Product;
//   onVerified: (data: VerifiedPlayer) => void;
// }

// export function VerificationForm({ product, onVerified }: VerificationFormProps) {
//   const [fields, setFields] = useState<ProductRequirement[] | null>(null);
//   const [values, setValues] = useState<Record<string, string>>({});
//   const [quantity, setQuantity] = useState(1);
//   const [error, setError] = useState<string | null>(null);
//   const [isPending, startTransition] = useTransition();

//   useEffect(() => {
//     let cancelled = false;
//     getProductRequirements(product.id)
//       .then((data) => {
//         if (!cancelled) setFields(data ?? []);
//       })
//       .catch(() => {
//         if (!cancelled) {
//           setFields([]);
//           setError("Couldn't load this product's fields.");
//         }
//       });
//     return () => {
//       cancelled = true;
//     };
//   }, [product.id]);

//   const total = Number(product.sellPriceEtb) * quantity;

//   function handleSubmit(e: React.FormEvent) {
//     e.preventDefault();
//     setError(null);

//     // Validate only fields that are required and visible
//     const missing = (fields ?? [])
//       .filter((f) => !values[f.fieldName]?.trim())
//       .map((f) => f.placeholder || f.fieldName);

//     if (missing.length > 0) {
//       setError(`Please fill: ${missing.join(", ")}`);
//       return;
//     }

//     startTransition(async () => {
//       const result = await validatePlayerForProduct({
//         productId: product.id,
//         requirements: values,
//       });

//       if (!result.ok) {
//         setError(result.error);
//         return;
//       }

//       onVerified({
//         player: result.player,
//         quantity,
//         requirements: values,
//       });
//     });
//   }

//   if (fields === null) {
//     return (
//       <div className="space-y-3 px-4 py-2">
//         {Array.from({ length: 2 }).map((_, i) => (
//           <div key={i} className="space-y-1.5">
//             <Skeleton className="h-3 w-24" />
//             <Skeleton className="h-8 w-full rounded-lg" />
//           </div>
//         ))}
//       </div>
//     );
//   }

//   return (
//     <form onSubmit={handleSubmit} className="space-y-4 px-4 pb-2">
//       <div className="rounded-lg border bg-muted/30 p-3 text-sm">
//         <p className="font-medium">{product.name}</p>
//         <p className="mt-0.5 text-xs text-muted-foreground">
//           {formatPrice(product.sellPriceEtb)} per unit
//         </p>
//       </div>

//       <div className="space-y-3">
//         {fields.map((field) => {
//           const options =
//             field.dataType === "SINGLE_SELECT" || field.dataType === "MULTI_SELECT"
//               ? (field.selectOptions as string[] | null)
//               : null;

//           return (
//             <div key={field.id} className="space-y-1.5">
//               <label className="text-xs font-medium text-muted-foreground">
//                 {field.placeholder || field.fieldName}
//               </label>
//               {options && options.length > 0 ? (
//                 <select
//                   value={values[field.fieldName] ?? ""}
//                   onChange={(e) =>
//                     setValues((v) => ({
//                       ...v,
//                       [field.fieldName]: e.target.value,
//                     }))
//                   }
//                   className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
//                   required
//                 >
//                   <option value="">Select…</option>
//                   {options.map((opt) => (
//                     <option key={opt} value={opt}>
//                       {opt}
//                     </option>
//                   ))}
//                 </select>
//               ) : (
//                 <Input
//                   type="text"
//                   inputMode={field.dataType === "NUMBER" ? "numeric" : "text"}
//                   placeholder={field.placeholder ?? field.fieldName}
//                   value={values[field.fieldName] ?? ""}
//                   onChange={(e) =>
//                     setValues((v) => ({
//                       ...v,
//                       [field.fieldName]: e.target.value,
//                     }))
//                   }
//                   disabled={isPending}
//                   required
//                 />
//               )}
//             </div>
//           );
//         })}

//         {/* ── Quantity Stepper ── */}
//         <div className="space-y-1.5">
//           <label className="text-xs font-medium text-muted-foreground">
//             Quantity
//           </label>
//           <div className="flex items-center gap-3">
//             <Button
//               type="button"
//               variant="outline"
//               size="icon-sm"
//               disabled={isPending || quantity <= 1}
//               onClick={() => setQuantity((q) => Math.max(1, q - 1))}
//             >
//               <IconMinus className="size-4" />
//             </Button>
//             <span className="flex-1 text-center text-sm font-medium">
//               {quantity}
//             </span>
//             <Button
//               type="button"
//               variant="outline"
//               size="icon-sm"
//               disabled={isPending || quantity >= 99}
//               onClick={() => setQuantity((q) => Math.min(99, q + 1))}
//             >
//               <IconPlus className="size-4" />
//             </Button>
//           </div>
//         </div>
//       </div>

//       <Separator />

//       <div className="flex items-center justify-between text-sm">
//         <span className="text-muted-foreground">Total</span>
//         <span className="font-semibold tabular-nums">
//           {formatPrice(total)}
//         </span>
//       </div>

//       {error ? (
//         <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
//           {error}
//         </p>
//       ) : null}

//       <Button type="submit" disabled={isPending} className="w-full">
//         {isPending ? (
//           <>
//             <Spinner className="size-4" />
//             Verifying player…
//           </>
//         ) : (
//           <>
//             <IconShieldCheck className="size-4" />
//             Verify &amp; Continue
//           </>
//         )}
//       </Button>
//     </form>
//   );
// }

"use client";

import { useEffect, useState, useTransition } from "react";
import { IconMinus, IconPlus, IconShieldCheck } from "@tabler/icons-react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Spinner } from "@/components/ui/spinner";
import { Skeleton } from "@/components/ui/skeleton";
import { Separator } from "@/components/ui/separator";
import {
  getProductRequirements,
  validatePlayerForProduct,
  type ProductRequirement,
} from "@/actions/user";
import { formatPrice, type Serialized } from "@/lib/utils";
import type { ProductModel } from "@/generated/prisma/models";

type Product = Serialized<ProductModel>;

export interface VerifiedPlayer {
  player: { id: string; name: string; region: string | null };
  quantity: number;
  requirements: Record<string, string>;
}

interface VerificationFormProps {
  product: Product;
  onVerified: (data: VerifiedPlayer) => void;
}

export function VerificationForm({ product, onVerified }: VerificationFormProps) {
  const [fields, setFields] = useState<ProductRequirement[] | null>(null);
  const [values, setValues] = useState<Record<string, string>>({});
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  useEffect(() => {
    let cancelled = false;
    getProductRequirements(product.id)
      .then((data) => {
        if (!cancelled) setFields(data ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setFields([]);
          setError("Couldn't load this product's fields.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [product.id]);

  const total = Number(product.sellPriceEtb) * quantity;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    // Validate only fields that are required and visible
    const missing = (fields ?? [])
      .filter((f) => !values[f.fieldName]?.trim())
      .map((f) => f.placeholder || f.fieldName);

    if (missing.length > 0) {
      setError(`Please fill: ${missing.join(", ")}`);
      return;
    }

    startTransition(async () => {
      const result = await validatePlayerForProduct({
        productId: product.id,
        requirements: values,
      });

      if (!result.ok) {
        setError(result.error);
        return;
      }

      onVerified({
        player: result.player,
        quantity,
        requirements: values,
      });
    });
  }

  if (fields === null) {
    return (
      <div className="space-y-3 px-4 py-2">
        {Array.from({ length: 2 }).map((_, i) => (
          <div key={i} className="space-y-1.5">
            <Skeleton className="h-3 w-24" />
            <Skeleton className="h-8 w-full rounded-lg" />
          </div>
        ))}
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4 px-4 pb-2">
      <div className="rounded-lg border bg-muted/30 p-3 text-sm">
        <p className="font-medium">{product.name}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatPrice(product.sellPriceEtb)} per unit
        </p>
      </div>

      <div className="space-y-3">
        {fields.map((field) => {
          const options =
            field.dataType === "SINGLE_SELECT" || field.dataType === "MULTI_SELECT"
              ? (field.selectOptions as string[] | null)
              : null;

          return (
            <div key={field.id} className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">
                {field.placeholder || field.fieldName}
              </label>
              {options && options.length > 0 ? (
                <select
                  value={values[field.fieldName] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [field.fieldName]: e.target.value,
                    }))
                  }
                  className="h-8 w-full rounded-lg border border-input bg-background px-2.5 text-sm outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                  required
                >
                  <option value="">Select…</option>
                  {options.map((opt) => (
                    <option key={opt} value={opt}>
                      {opt}
                    </option>
                  ))}
                </select>
              ) : (
                <Input
                  type="text"
                  inputMode={field.dataType === "NUMBER" ? "numeric" : "text"}
                  placeholder={field.placeholder ?? field.fieldName}
                  value={values[field.fieldName] ?? ""}
                  onChange={(e) =>
                    setValues((v) => ({
                      ...v,
                      [field.fieldName]: e.target.value,
                    }))
                  }
                  disabled={isPending}
                  required
                />
              )}
            </div>
          );
        })}

        {/* ── Quantity Stepper ── */}
        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted-foreground">
            Quantity
          </label>
          <div className="flex items-center gap-3">
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={isPending || quantity <= 1}
              onClick={() => setQuantity((q) => Math.max(1, q - 1))}
            >
              <IconMinus className="size-4" />
            </Button>
            <span className="flex-1 text-center text-sm font-medium">
              {quantity}
            </span>
            <Button
              type="button"
              variant="outline"
              size="icon-sm"
              disabled={isPending || quantity >= 99}
              onClick={() => setQuantity((q) => Math.min(99, q + 1))}
            >
              <IconPlus className="size-4" />
            </Button>
          </div>
        </div>
      </div>

      <Separator />

      <div className="flex items-center justify-between text-sm">
        <span className="text-muted-foreground">Total</span>
        <span className="font-semibold tabular-nums">
          {formatPrice(total)}
        </span>
      </div>

      {error ? (
        <p className="rounded-lg border border-destructive/30 bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {error}
        </p>
      ) : null}

      <Button type="submit" disabled={isPending} className="w-full">
        {isPending ? (
          <>
            <Spinner className="size-4" />
            Verifying player…
          </>
        ) : (
          <>
            <IconShieldCheck className="size-4" />
            Verify &amp; Continue
          </>
        )}
      </Button>
    </form>
  );
}