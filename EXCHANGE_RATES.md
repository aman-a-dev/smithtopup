# Shop2Topup profit monitoring configuration

Set these server-side environment variables to configure the dashboard's profit calculations:

```env
ACTUAL_USD_RATE_ETB=190
SHOP2TOPUP_USD_RATE_ETB=200
```

The profit card reads successful `COMPLETED` orders and existing `OrderItem` provider charges. It excludes failed, cancelled, refunded, and partially refunded orders and does not treat wallet deposits as product expenses. Because the current schema has no wallet-deposit ledger, **USD deposited** is shown as a derived capital figure: current Shop2Topup wallet plus historical provider USD consumption.
