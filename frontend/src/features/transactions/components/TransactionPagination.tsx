import type { TransactionPage } from "../../../api/types";
import { Select } from "../../../components/ui/Select";
import { Icon } from "../../../components/ui/Icon";

interface PaginationProps {
  data: TransactionPage;
  pending: boolean;
  onPage: (page: number) => void;
  onLimit: (limit: number) => void;
}

export function TransactionPagination({
  data,
  pending,
  onPage,
  onLimit,
}: PaginationProps) {
  const numbers =
    data.total_pages <= 7
      ? Array.from({ length: data.total_pages }, (_, index) => index + 1)
      : [
          ...new Set([
            1,
            data.total_pages,
            data.page - 1,
            data.page,
            data.page + 1,
          ]),
        ]
          .filter((page) => page >= 1 && page <= data.total_pages)
          .sort((a, b) => a - b);
  const pages: (number | string)[] = [];
  for (const number of numbers) {
    const previous = pages.at(-1);
    if (typeof previous === "number" && number - previous > 1)
      pages.push(`gap-${number}`);
    pages.push(number);
  }
  const first = data.total ? (data.page - 1) * data.limit + 1 : 0;
  const last = Math.min(data.page * data.limit, data.total);
  return (
    <div className="transactions-footer">
      <p role="status">
        Showing {first}–{last} of {data.total} transactions
      </p>
      <div className="pagination-settings">
        <nav className="page-numbers" aria-label="Transaction pages">
          <button
            className="page-arrow"
            type="button"
            aria-label="Previous page"
            disabled={pending || data.page === 1}
            onClick={() => onPage(data.page - 1)}
          >
            <Icon name="left" />
          </button>
          {pages.map((page) =>
            typeof page === "number" ? (
              <button
                className="page-number"
                key={page}
                type="button"
                aria-label={`Page ${page}`}
                aria-current={page === data.page ? "page" : undefined}
                disabled={pending}
                onClick={() => onPage(page)}
              >
                {page}
              </button>
            ) : (
              <span key={page} className="page-gap">
                …
              </span>
            ),
          )}
          <button
            className="page-arrow"
            type="button"
            aria-label="Next page"
            disabled={pending || data.page >= data.total_pages}
            onClick={() => onPage(data.page + 1)}
          >
            <Icon name="right" />
          </button>
        </nav>
        <div className="rows-per-page">
          <span>Rows per page:</span>
          <Select
            label="Rows per page"
            value={String(data.limit)}
            disabled={pending}
            placement="top"
            options={[25, 50, 100].map((limit) => ({
              value: String(limit),
              label: String(limit),
            }))}
            onChange={(value) => onLimit(Number(value))}
          />
        </div>
      </div>
    </div>
  );
}
