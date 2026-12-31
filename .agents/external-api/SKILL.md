---
name: External APIs used in the project 
description: 3rd party api and services
---


# payment Verification links.et 

Integrate links.et into this project. Read https://links.et/agents.md first: it has the base URL, the auth header, both endpoints, the response envelope, every error code with its retry rule, and the limits. https://links.et/llms-full.txt has the full documentation if you need more detail. My API key is in the LINKS_ET_API_KEY environment variable.


verification of this receipt (Telebirr)

https://transactioninfo.ethiotelecom.et/receipt/DLK9UDAAMT

return
```json
{
  "source": "telebirr-html",
    "payerName": "Amanuel Anteneh Gashu",
      "receiptNo": "DLK9UDAAMT",
        "serviceFee": "1.74 Birr",
          "paymentDate": "20-12-2026 20:28:09",
            "paymentMode": "telebirr",
              "paymentReason": "Send Money to Registered Customer",
                "serviceFeeVAT": "0.26 Birr",
                  "settledAmount": "185 Birr",
                    "paymentChannel": "API/App",
                      "payerTelebirrNo": "2519****1919",
                        "totalPaidAmount": "187 Birr",
                          "payerAccountType": "Individual Customer",
                            "creditedPartyName": "Meki Mohammed Nuru",
                              "transactionStatus": "Completed",
                                "creditedPartyAccountNo": "2519****3613"
}
```

if it wrong 

telebirr has no receipt under this number.
detected as Detected from URL · upstream returned HTTP 200

https://links.et/docs/verify-image
https://links.et/docs/verify
https://links.et/docs/authentication

https://links.et/screenshots
https://links.et/docs/rate-limits
https://links.et/docs/errors
https://links.et/docs/health
https://links.et/docs/providers
https://links.et/docs/agents
https://links.et/docs/webhooks
https://links.et/docs/integration-flows




