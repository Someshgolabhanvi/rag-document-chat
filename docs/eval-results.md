# Evaluation results

Date: 2026-12-12  
Model: openai/gpt-oss-120b  
Abstain gate (MIN_SIM): 0.10  
Documents: a 2-page handbook, a table-based rate card, a vendor contract (all generated in code)  
**Score: 17/17**

| # | Question | Expected | Got | Pass |
|---|---|---|---|---|
| 1 | How many days of paid annual leave do employees get? | contains "24" | 24 days | yes |
| 2 | How many sick leave days are there per year? | contains "12" | 12 days per year | yes |
| 3 | What is the notice period for managers? | contains "60" | 60 days | yes |
| 4 | How many days per week can staff work remotely? | contains "2" | 2 days per week | yes |
| 5 | What are the working hours? | contains "9:30" | 9:30 am to 6:00 pm, Monday to Friday | yes |
| 6 | What does the Team plan cost per month? | contains "49" | $49 per month | yes |
| 7 | How many seats does the Business plan include? | contains "50" | The Business plan includes 50 seats. | yes |
| 8 | Is there a discount for annual billing? | contains "20" | Yes, there is a 20 percent discount for annual billing. | yes |
| 9 | Who is the vendor in the contract? | contains "Northwind" | Northwind Traders | yes |
| 10 | How long is the contract term? | contains "24" | 24 months | yes |
| 11 | What interest applies to late payments? | contains "1.5" | 1.5 percent interest per month | yes |
| 12 | Which law governs the agreement? | contains "Karnataka" | The agreement is governed by the laws of Karnataka, India. | yes |
| 13 | How much notice is needed to terminate the vendor contract? | contains "90" | 90 days | yes |
| 14 | What is the CEO's salary? | should abstain | abstained | yes |
| 15 | What is the capital of Mars? | should abstain | abstained | yes |
| 16 | What is the refund policy for the Starter plan? | should abstain | abstained | yes |
| 17 | Does the company offer dental insurance? | should abstain | abstained | yes |
