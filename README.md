<h1 align="center">📋</h1>
<p align="center"><strong>Copy the AdBlock subscription URL</strong></p>

```text
https://raw.githubusercontent.com/MandemSec/PersianBlocker-AdBlock/master/PersianBlocker-AdBlock.txt
```

# PersianBlocker for AdBlock

Convert the [PersianBlocker](https://github.com/PersianBlocker/PersianBlocker) filter list for AdBlock.

## AdBlock filter list

To subscribe in the AdBlock desktop extension, open **Settings → Filter Lists → Custom Filter Lists**. Paste the URL above into the URL field and click **Subscribe**.

AdBlock checks subscribed lists for updates automatically. Filters you pasted manually remain separate.

Some upstream rules cannot be safely translated. See [conversion.tsv](conversion.tsv) for skipped and partial rules.

## Updates and development

The GitHub Action is configured to fetch the latest upstream inputs and run the converter daily. Generated results are published in this repository when they change.

Install dependencies with `npm ci` first. To run locally with Node.js, use `npm test` and `npm run convert`. The upstream license is included in [LICENSE.upstream](LICENSE.upstream).
