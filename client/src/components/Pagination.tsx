interface Props {
  page: number;
  totalPages: number;
  total: number;
  onChange: (page: number) => void;
}

export function Pagination({ page, totalPages, total, onChange }: Props) {
  return (
    <div className="pagination">
      <span className="muted">
        {total} ticket{total === 1 ? '' : 's'}
      </span>
      {totalPages > 1 && (
        <div className="pages">
          <button
            className="btn btn-secondary btn-sm"
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
          >
            ← Previous
          </button>
          <span className="muted">
            Page {page} of {totalPages}
          </span>
          <button
            className="btn btn-secondary btn-sm"
            disabled={page >= totalPages}
            onClick={() => onChange(page + 1)}
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
