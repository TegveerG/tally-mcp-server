# Tally Prime MCP Server
Tally Prime MCP (Model Context Protocol) Server implementation to feed Tally Prime ERP data to popular LLM like Claude, ChatGPT supporting MCP client. This MCP Server helps expose functionalities of Tally to LLM directly.

## Develop on macOS without Tally

This fork includes a synthetic, read-only Tally XML simulator. It exercises the same HTTP connector used for a real Tally installation, but its small fixture dataset does not establish compatibility with an office company.

```sh
npm ci
npm test
npm run sim
```

In another terminal, configure an MCP client to run `node /absolute/path/to/tally-mcp-server/dist/index.mjs` with `TALLY_HOST=127.0.0.1`, `TALLY_PORT=9000`, and `TALLY_WRITE_MODE=read_only`. The simulator serves a synthetic company, two ledgers, two stock items, and a dated Bills Receivable fixture. It listens only on `127.0.0.1` and rejects imports. The test suite covers XML transport, read-only tool discovery, and receivables aging before and after a partial payment and a separate synthetic credit. The generic Bill collection remains a static example, and the mock credit does not establish how a live Tally installation reports on-account receipts.

For a UTM test, run Tally.ERP 9 in the Windows VM with its XML HTTP server enabled, then set `TALLY_HOST` to the VM's private IP and `TALLY_PORT` to its configured port. A Mac-to-VM test with Tally.ERP 9 on port 9001 verified company, group, ledger, and stock-item reads, ledger creation in a dummy company, and an empty Bill collection query. This does not yet establish compatibility for every report or a populated bill-wise company. Do not expose Tally's XML port to the public internet.

### Synthetic ERP 9 receivables fixture

`npm run fixture:generate` writes a readable JSON source and three Tally XML import files under `private/fixtures/receivables-v1/`. The `private/` directory is ignored by Git. The tracked generator is `scripts/receivables-fixture.mjs`. Its five synthetic sales bills span every aging bucket as of 1 Dec 2026; one receipt partly settles an invoice. The sales entries deliberately omit GST and inventory, so they are accounting test records, not tax invoices or a live stock dataset.

Use only the `Bakshi Dummy ERP 9` company. Enable bill-wise details in F11, confirm that the books cover the fixture dates, and take a Tally/VM backup or snapshot before importing. If running Tally in educational mode, first check whether it accepts the fixture's voucher dates. With the VM's current private IP:

```sh
npm run build
npm run fixture:generate
TALLY_HOST=192.168.64.7 TALLY_PORT=9001 npm run fixture:import
TALLY_HOST=192.168.64.7 TALLY_PORT=9001 npm run fixture:verify
```

The importer refuses to run when its prefixed ledgers already exist. The verifier compares individual rows from Tally's dated Bills Receivable report with the JSON expectations, checks the pre-receipt balance at an earlier date, reconciles the synthetic customer, sales, and bank ledgers, then calls the MCP `receivables-aging` tool. Tally responses and observed results are saved beside the fixture. The tool uses this dated report because the raw Bill collection ignored the requested as-of date in the live ERP 9 test. In educational mode, Tally may silently constrain the requested report date; use a permitted date and verify it in Tally's UI. Compare the results with Tally.ERP 9's Overdue Receivables screen as a separate acceptance check.

### Write modes and remote access

`TALLY_WRITE_MODE` defaults to `read_only`. Set `draft_only` to expose voucher tools while forcing every imported voucher to be optional. `approved_write` additionally exposes ledger changes and master deletion. `BLOCK_WRITE=1` remains a read-only override; `BLOCK_WRITE=0` does not enable writes. Use `approved_write` only with an authorized test company until live validation is complete. These modes are technical controls; they do not provide a human approval workflow or audit trail.

The remote HTTP MCP server requires `PASSWORD` of at least 12 characters and binds to `127.0.0.1` unless `MCP_BIND_HOST` is set explicitly. Keep remote access behind a private network or trusted reverse proxy. The stdio MCP server does not need this password.


## Prerequisites
* Tally Prime (Silver / Gold)
* Node JS

Ensure below things are pre-installed and setup:
* Ensure to [download & install Node JS](https://nodejs.org/en) from official website
* XML Port of Tally Prime must be enabled (F1 &gt; Settings &gt; Connectivity &gt; Client/Server configuration) with below settings
```
TallyPrime acts as = Server
Port = 9000
```

*Note: Kindly avoid using Educational version of Tally Prime, which has limitations of date range. It will result in invalid / partial data being fed to LLM, leading to highly degraded &amp; incorrect responses.*

## Download
Avoid cloning repository directly. Utility is available for download (with required dependencies) on below link <br>
[https://excelkida.com/resource/tally-mcp-server-v7.15.zip](https://excelkida.com/resource/tally-mcp-server-v7.15.zip)

One-click installer **extension** for **Claude Desktop**<br>
[https://excelkida.com/resource/tally-mcp-server-v7.15.mcpb](https://excelkida.com/resource/tally-mcp-server-v7.15.mcpb)

Last updated: version **7.15** [15-Dec-2026]

Refer docs/CHANGELOG.md for details

## Contact
Project developed & maintained by:

**Dhananjay Gokhale** <br>
(Chartered Accountant)

Email: **info@excelkida.com** <br>
Whatsapp: **(+91) 90284-63366**

## Supported Platform
Implementation was tested on below AI platform

|Platform|Local|Remote|
|--|--|--|
|Claude AI| :heavy_check_mark: | :heavy_check_mark: |
|ChatGPT| :heavy_check_mark: | :heavy_check_mark: |
|Gemini|| :heavy_check_mark: |
|Grok|| :heavy_check_mark: |
|Mistral|| :heavy_check_mark: |
|LM Studio| :heavy_check_mark: ||


## Setup (Local)
This mode of setup is to be used when MCP Client (like Claude Desktop, Perplexity etc.) and Tally Prime both exists in local PC. MCP Client software itself runs the MCP Server internally in such scenario.

Simply download &amp; extract zip file somewhere on the disk.  Assuming that we downloaded &amp; extracted zip file on below path (folder)
```
D:\Software\Tally MCP Server
```

<image src="https://excelkida.com/image/github/explorer-tally-mcp-server.png" height="265" width="766" />

A sample setup for few popular tools is demonstrated.

### Claude Desktop
Video tutorial: [Claude Desktop (extension)](https://www.youtube.com/watch?v=0xeVSe2otJM)

Desktop version of Claude AI supports loading of local MCP server. Ensure you have Pro / Team / Max / Enterprise subscription of Claude, which supports higher limit compared to Free. MCP makes multiple calls to Tally for validation and inference, which might exhaust free limits quickly. Download Claude Desktop from following link
[claude.ai/download](https://claude.ai/download)

#### One-click installation (via Extension)

Go to menu &gt; File &gt; Settings

<image src="https://excelkida.com/image/github/claude-desktop-settings-menu.png" height="185" width="335">

Desktop app &gt; Extensions &gt; Manage

<image src="https://excelkida.com/image/github/claude-desktop-setting-app.png" height="788" width="1040" />

Click **Advanced Settings** button

<image src="https://excelkida.com/image/github/claude-desktop-extension-advance-settings.png" height="932" width="1072" />

Click on install extension button

<image src="https://excelkida.com/image/github/claude-desktop-extension-page-1.png" height="1306" width="1580">

Browse the extension file (with file extension mcpb) download at the start

<image src="https://excelkida.com/image/github/claude-desktop-extension-install-1.png" height="828" width="1026">

A dialog window will appear asking *Do you want to install Tally Prime?* click **Install** button, which would install the Tally MCP Server

#### Installation via Config file

Go to menu &gt; File &gt; Settings &gt; Desktop app &gt; Extensions > Manage

<image src="https://excelkida.com/image/github/claude-desktop-setting-app.png" height="788" width="1040" />

This will open Extension management page. Click **Edit config** button

<image src="https://excelkida.com/image/github/claude-desktop-local-mcp.png" height="908" width="1068" />

This will open My Computer window. Right click and edit **claude_desktop_config.json** file (via Notepad) with as below JSON
```json
{
  "mcpServers": {
	  "Tally Prime": {
		  "command": "node",
		  "args": ["D:\\Software\\Tally MCP Server\\dist\\index.mjs"]
	  }
  }
}
```
*Note: single slash in folder path needs to be substituted with double slash*

Save the file. Close Claude Desktop (menu &gt; File &gt; Exit) and again re-launch it.

Verify by clicking on Tools button and check if Tally Prime appears in the list (screenshot below)

<image src="https://excelkida.com/image/github/claude-desktop-tally-mcp-server-tool-display.png" height="595" width="722" />

### ChatGPT Desktop
Video tutorial: [ChatGPT Desktop](https://www.youtube.com/watch?v=RU1xmQilO1o)

Download &amp; install ChatGPT Desktop from Microsoft Store. Login to it.

Go to Edit &gt; Settings

Navigate to Integration &gt; Plugins. Click **Add** button and choose **Add MCP Server**

<image src="https://excelkida.com/image/github/chatgpt-desktop-plugin-add-mcp.png" height="798" width="1228">

In the MCP settings page enter / apply below options or values <br>
**Name** = *Tally Prime* (or any other value) <br>
**Command to launch** = *node* <br>
**Arguments** = *D:\\Software\\Tally MCP Server\\dist\\index.mjs* (or other path)

<image src="https://excelkida.com/image/github/chatgpt-desktop-stdio-settings.png" height="884" width="866">

Click **Save** button

Close &amp; Re-Open ChatGPT Desktop app

## Setup (Cloud)
This mode of setup is to be used, when using browser-based MCP client like ChatGPT, Claude AI, Copilot, OR mobile-based app for these LLM which cannot access Tally Prime running inside local PC. In this scenario, MCP Server needs to run as web-server, internally connected to Tally securely. Setup is quite complicated, and is covered in detail in **docs** folder of this project.
* [Linux-based Server](docs/server-setup-linux.md)
* Windows Server (exploration in-progress)

## Available Tools

This fork currently exposes 24 MCP tools in `approved_write` mode. Fewer tools are available in the default `read_only` mode.

### metadata-collection
Returns metadata for supported collections.

**Input**
No input.

**Output**
JSON array with objects containing:
1. `collection`
1. `description`

### query-option-values
Returns predefined option values used by input fields.

**Input**
|Argument|Description|
|--|--|
|optionName|Supported: `country-state`|

**Output**
JSON array of option values for the selected option name.

### metadata-fields
Returns field metadata for a selected collection.

**Input**
|Argument|Description|
|--|--|
|collection|Collection name. Use `metadata-collection` to discover valid values|

**Output**
JSON array of field metadata containing field name, description (if any), and normalized datatype (`string`, `number`, `date`, `boolean`).

### query-database
Runs SQL query on in-memory pglite tables previously created by reporting tools.

**Input**
|Argument|Description|
|--|--|
|sql|SELECT query only|
|outputFormat|One of `JSON Array of Objects`, `JSON with Schema and Rows`, `CSV`, `Markdown Table`. Default is JSON Array of Objects which is preferred format|

**Output**
Query result in tab-separated text format.

### query-collection
Queries a Tally collection for selected fields and caches output in an in-memory table.

**Input**
|Argument|Description|
|--|--|
|collection|Collection name|
|fields|Array of field names to fetch|
|targetCompany (optional)|Company name (defaults to active company)|
|fromDate (optional)|Date in YYYY-MM-DD|
|toDate (optional)|Date in YYYY-MM-DD|

**Output**
JSON: `{ "tableID": "..." }`

### list-master
Fetches list of masters for validation and auto-completion.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|collection|One of: `group`, `ledger`, `vouchertype`, `unit`, `godown`, `stockgroup`, `stockitem`, `costcategory`, `costcentre`, `attendancetype`, `company`, `currency`, `gstin`, `gstclassification`|
|containsFilter (optional)|filter to apply CONTAINS operation to restrict values|

**Output**
JSON: `{ "list": [ ... ] }`

### chart-of-accounts
Extracts Chart of Accounts (or Group hierarchy) useful for preparing Balance Sheet, Profit and Loss, Trial Balance

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|

**Output**
JSON: `{ "tableID": "..." }` with columns:
1. `ledger_name`
1. `group_name`
1. `primary_group`
1. `bs_pl` (boolean) [**true** = Profit &amp; Loss  / **false** = Balance Sheet]
1. `dr_cr` (boolean) [**true** = Debit / **false** = Credit]
1. `affects_gross_profit` (boolean) [**true** = Affects Gross Profit / **false** = Does not affect Gross Profit]
1. `sort_position` (number)

### trial-balance
Fetches trial balance for period.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|fromDate|Date in YYYY-MM-DD|
|toDate|Date in YYYY-MM-DD|
|group_name (optional)|Filter by group name|

**Output**
JSON: `{ "tableID": "..." }` with columns:
1. `ledger_name`
1. `group_name`
1. `opening_balance` (number) [**negative** = Debit / **positive** = Credit]
1. `net_debit`
1. `net_credit`
1. `closing_balance` (number) [**negative** = Debit / **positive** = Credit]

**Sample Prompt**
I need trial balance for FY 2025-26 from my tally

### profit-loss
Fetches profit and loss data for period.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|fromDate|Date in YYYY-MM-DD|
|toDate|Date in YYYY-MM-DD|

**Output**
JSON: `{ "tableID": "..." }` with columns:
1. `ledger_name`
1. `group_name`
1. `closing_balance` (number) [**negative** = Debit / **positive** = Credit]

**Sample Prompt**
Analyze profit loss for FY 2025-26 from my tally and display key ratio like Gross Profit Ratio, Net Profit Ratio, etc

### balance-sheet
Fetches balance sheet data for period.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|fromDate|Date in YYYY-MM-DD|
|toDate|Date in YYYY-MM-DD|

**Output**
JSON: `{ "tableID": "..." }` with columns:
1. `ledger_name`
1. `group_name`
1. `closing_balance` (number) [**negative** = Debit / **positive** = Credit]

**Sample Prompt**
Analyze balance sheet for FY 2025-26 from my tally and help me understand how is my business performing with some key ratios

### stock-summary
Fetches stock item summary for period.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|fromDate|Date in YYYY-MM-DD|
|toDate|Date in YYYY-MM-DD|
|stockGroup (optional)|Filter by stock group name|

**Output**
JSON: `{ "tableID": "..." }` with columns:
1. `stock_item_name`
1. `stock_group_name`
1. `opening_quantity` (number)
1. `opening_value` (number) [**negative** = Debit / **positive** = Credit]
1. `inward_quantity` (number)
1. `inward_value` (number)
1. `outward_quantity` (number)
1. `outward_value` (number)
1. `closing_quantity` (number)
1. `closing_value` (number) [**negative** = Debit / **positive** = Credit]

**Sample Prompt**
Analyze stock summary for FY 2025-26 in tally and help me identify my top 10 selling items value-wise

### ledger-balance
Returns ledger closing balance as on date.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|ledgerName|Exact ledger name|
|toDate|Date in YYYY-MM-DD|

**Output**
JSON: `{ "amount": number }` where negative = Debit and positive = Credit.

**Sample Prompt**
What is closing balance of ledger Amazon as on 31 mar 2026 in tally

### stock-item-balance
Returns stock item closing quantity as on date.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|itemName|Exact stock item name|
|toDate|Date in YYYY-MM-DD|

**Output**
JSON: `{ "quantity": number, "unit_of_measurement": string }` when found.

**Sample Prompt**
How many units of Drift Runner Men Black shoes are in stock as on today in my tally

### bills-outstanding
Fetches receivable/payable bill-wise outstanding as on date.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|nature|`receivable` or `payable`|
|toDate|Date in YYYY-MM-DD|

**Output**
JSON: `{ "tableID": "..." }` with columns:
1. `bill_date`
1. `reference_number`
1. `outstanding_amount`
1. `party_name`
1. `overdue_days`

**Sample Prompt**
Analyze customer outstanding as on 31 Dec 2026 and create a pie chart of it from tally

### receivables-aging
Summarizes outstanding customer bills from Tally.ERP 9's dated Bills Receivable report. Buckets are current, 1–30, 31–60, 61–90, and over 90 days past due. Debit balances are reported as positive receivables; credit balances are shown separately. This tool requires bill-wise tracking in Tally. The synthetic fixture was checked against the built-in report export; other ERP 9 releases and populated business companies still need validation.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name; defaults to active company|
|asOfDate|Date in YYYY-MM-DD|

### ledger-account
Fetches ledger account statement for period.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|ledgerName|Ledger name|
|fromDate|Date in YYYY-MM-DD|
|toDate|Date in YYYY-MM-DD|

**Output**
JSON: `{ "tableID": "..." }` with columns:
1. `guid`
1. `date`
1. `voucher_type`
1. `voucher_number`
1. `alternate_ledger`
1. `party_name`
1. `amount` (number) [**negative** = Debit / **positive** = Credit]
1. `narration`

**Sample Prompt**
Analyze Amazon ledger for FY 2025-26 and create a column chart of monthly sales from tally

### stock-item-account
Fetches stock item account statement for period.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|itemName|Stock item name|
|fromDate|Date in YYYY-MM-DD|
|toDate|Date in YYYY-MM-DD|

**Output**
JSON: `{ "tableID": "..." }` with columns:
1. `date`
1. `voucher_type`
1. `voucher_number`
1. `party_ledger`
1. `quantity`
1. `amount` (number) [**negative** = Debit / **positive** = Credit]
1. `narration`
1. `tracking_number`
1. `voucher_category`

**Sample Prompt**
Analyze item ledger for Drift Runner Men Black and identify variance in sales price in tally

### ledger-create-update
Creates or updates one or more ledger.

**Note: This tool has ability to modify existing ledger. Always backup your Company before instructing this tool.**

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|masters|Array of ledger master objects to create/update|

Master ledger object accepts following

|Property|Description|
|--|--|
|name|Ledger name or New Ledger name (during update)|
|_name|Existing ledger name|
|parent|Group under which ledger would exists|
|openingBalance|(optional) Opening Balance of the Ledger|
|isBillWise|(optional) flag to set Bill-by-Bill referencing|
|billCreditPeriod|(optional) Credit Period for bill in days|
|mailingDetails|(optional) Business Name for mailing purpose, country, state, pincode, address|
|gstRegistrationDetails|(optional) GST registration details like GST Number, Registration Type, Place of Supply (state)|

**Output**
JSON result returned by import operation (success/failure details).

**Sample Prompt**
Create a ledger for the customer Amazon with address ... and GST number ... in tally

### delete-master
Delete one (or more) masters from Tally

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|collection|Type of master or collection to delete. One of: `group`, `ledger`, `vouchertype`, `unit`, `godown`, `stockgroup`, `stockitem`, `costcategory`, `costcentre`, `attendancetype`, `company`, `currency`, `gstin`, `gstclassification` |
|name|array of name(s) of master to be deleted|

**Output**
JSON result returned by delete operation (count of deleted, skipped, etc).

**Sample Prompt**
Delete ledger Amazon from my tally

### voucher-journal
Creates one (or more) Journal vouchers in Tally.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|vouchers|Array of journal voucher objects to create|

Voucher object accepts following

|Property|Description|
|--|--|
|isoptional|(optional) Set to `true` to create Optional voucher|
|date|Voucher date in YYYY-MM-DD|
|voucherType|(optional) Voucher type (defaults to `Journal` and must belong to Journal parent)|
|voucherNumber|(optional) Voucher number|
|narration|(optional) Narration text|
|accountingEntry|Array of accounting lines (minimum 2 lines and sum of amount must be zero)|

Accounting entry object accepts following

|Property|Description|
|--|--|
|ledgerName|Ledger name|
|amount|Amount for the line (**positive** = Credit / **negative** = Debit)|

**Output**
JSON result returned by import operation (success/failure details).

**Sample Prompt**
Book depreciation on Furniture of 30500 on 31 mar 2022 in tally

### voucher-receipt
Creates one or more Receipt vouchers in Tally.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|vouchers|Array of receipt voucher objects to create|

Receipt voucher object accepts following:

|Property|Description|
|--|--|
|isoptional (optional)|Set to `true` to create an Optional voucher. It must be manually made regular in Tally to affect the books of accounts.|
|date|Voucher date in YYYY-MM-DD|
|voucherType|Receipt voucher type; must belong to the Receipt parent|
|voucherNumber (optional)|Voucher number|
|narration (optional)|Narration text|
|ledgerCashBank|Ledger under `Cash-in-Hand`, `Bank Accounts`, `Bank OD A/c`, or `Bank OCC A/c`|
|receiptAmount|Cash/bank entry amount; must be negative (debit)|
|bankAllocations|Array of bank allocation objects; the allocation amounts must sum to `receiptAmount`|
|accountingEntry|Array of other ledger entries (at least one); amounts must balance with `receiptAmount` so the voucher total is zero|

Bank allocation object accepts following:

|Property|Description|
|--|--|
|instrumentDate (optional)|Instrument date in YYYY-MM-DD; defaults to the voucher date|
|transactionType|One of `ATM`, `Card`, `Cash`, `Cheque/DD`, `ECS`, `e-Fund Transfer`, `Electronic Cheque`, `Electronic DD/PO`, `UPI`, `Others`|
|virtualPaymentAddress (optional)|Virtual payment address for UPI transactions|
|instrumentNumber (optional)|Instrument/reference number, such as a cheque number or UTR|
|bankName (optional)|Bank name|
|amount|Allocation amount; positive is credit and negative is debit|

Accounting entry object accepts following:

|Property|Description|
|--|--|
|ledgerName|Ledger name|
|amount|Amount for the ledger; positive is credit and negative is debit. The other ledger entries are usually credits.|

**Output**
JSON result returned by import operation (success/failure details).

**Sample Prompt**
Book a receipt of 15000 from Amazon in HDFC Bank with Cheque number 156207 on 15-Nov-2021 in tally

### voucher-payment
Creates one or more Payment vouchers in Tally.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|vouchers|Array of payment voucher objects to create|

Payment voucher object accepts following:

|Property|Description|
|--|--|
|isoptional (optional)|Set to `true` to create an Optional voucher. It must be manually made regular in Tally to affect the books of accounts.|
|date|Voucher date in YYYY-MM-DD|
|voucherType|Payment voucher type; must belong to the Payment parent|
|voucherNumber (optional)|Voucher number|
|narration (optional)|Narration text|
|ledgerCashBank|Ledger under `Cash-in-Hand`, `Bank Accounts`, `Bank OD A/c`, or `Bank OCC A/c`|
|paymentAmount|Cash/bank entry amount; must be positive (credit)|
|bankAllocations|Array of bank allocation objects; the allocation amounts must sum to `paymentAmount`|
|accountingEntry|Array of other ledger entries (at least one); amounts must balance with `paymentAmount` so the voucher total is zero|

Bank allocation object accepts the same properties and transaction types documented under [voucher-receipt](#voucher-receipt).

Accounting entry object accepts following:

|Property|Description|
|--|--|
|ledgerName|Ledger name|
|amount|Amount for the ledger; positive is credit and negative is debit. The other ledger entries are usually debits.|

**Output**
JSON result returned by import operation (success/failure details).

**Sample Prompt**
Book a cash payment of 15000 to Amazon on 1 dec 2021 in tally

### voucher-contra
Creates one or more Contra vouchers in Tally for transferring funds between cash and bank accounts.

**Input**
|Argument|Description|
|--|--|
|targetCompany (optional)|Company name (defaults to active company)|
|vouchers|Array of contra voucher objects to create|

Contra voucher object accepts following:

|Property|Description|
|--|--|
|isoptional (optional)|Set to `true` to create an Optional voucher. It must be manually made regular in Tally to affect the books of accounts.|
|date|Voucher date in YYYY-MM-DD|
|voucherType (optional)|Contra voucher type; must belong to the Contra parent (defaults to `Journal`)|
|voucherNumber (optional)|Voucher number|
|narration (optional)|Narration text|
|accountingEntry|Exactly two cash/bank ledger entries: credit entry first, then debit entry. Amounts must sum to zero.|

Accounting entry object accepts following:

|Property|Description|
|--|--|
|ledgerName|Cash/bank ledger name; must be under `Cash-in-Hand`, `Bank Accounts`, `Bank OD A/c`, or `Bank OCC A/c`|
|amount|Amount for the ledger; positive is credit and negative is debit|

**Output**
JSON result returned by import operation (success/failure details).

**Sample Prompt**
Book a cash withdrawl of 5000 from HDF bank on 15-dec-2021 in tally

### set-company
Sets active company context in Tally Prime.

**Input**
|Argument|Description|
|--|--|
|companyName|Company name to activate|

**Output**
JSON string: `"OK"` on success.

### set-period
Sets active reporting period context in Tally Prime.

**Input**
|Argument|Description|
|--|--|
|fromDate|Start date in YYYY-MM-DD|
|toDate|End date in YYYY-MM-DD|

**Output**
JSON string: `"OK"` on success.

## Environment Variables

End-users are free to hard-code few settings which needs to be applied

|Variable|Description|
|--|--|
|TALLY_PORT|Port Number of XML Server of Tally (*optional*, default is **9000**)|
|TALLY_HOST|Host name or IP where XML Server is running (*optional*, default is **localhost**)|
|BLOCK_WRITE|Legacy override: `1` forces read-only. `0` does not enable writes.|
|TALLY_WRITE_MODE|`read_only` (default), `draft_only` (optional vouchers only), or `approved_write` (all write tools).|
|TALLY_TIMEOUT_MS|Total HTTP request deadline in milliseconds (default 10000).|
|TALLY_MAX_RESPONSE_BYTES|Maximum XML response size in bytes (default 10485760).|
|MCP_BIND_HOST|Remote HTTP MCP bind address (default `127.0.0.1`).|
|PORT|Tally MCP Server port number. Applicable only if Tally Prime MCP Server is deployed as Remote MCP server (*optional*, default is **3000**). Not applicable for Claude Desktop|
|MCP_DOMAIN|Domain name of Tally MCP Server website (*optional*, default is https://localhost:9000). Not applicable for Claude Desktop|
|PASSWORD|Required for remote HTTP MCP; choose a unique value of at least 12 characters. Not used for stdio.|
