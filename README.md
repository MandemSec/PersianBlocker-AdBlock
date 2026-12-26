# PersianBlocker for AdBlock

Convert the [PersianBlocker](https://github.com/PersianBlocker/PersianBlocker) filter list for AdBlock.

## AdBlock filter list

Open [PersianBlocker-AdBlock.txt](PersianBlocker-AdBlock.txt), copy its contents, and paste them into AdBlock's custom filter list.

Some upstream rules cannot be safely translated. See [conversion.tsv](conversion.tsv) for skipped and partial rules.

## Updates and development

The GitHub Action is configured to fetch the latest upstream inputs and run the converter daily. Generated results are published in this repository when they change.

Install dependencies with `npm ci` first. To run locally with Node.js, use `npm test` and `npm run convert`. The upstream license is included in [LICENSE.upstream](LICENSE.upstream).