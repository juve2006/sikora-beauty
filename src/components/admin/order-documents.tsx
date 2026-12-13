'use client';

import { useConfig, useDocumentInfo } from '@payloadcms/ui';

const documents = [
  ['packing-slip', 'Пакувальний лист'],
  ['sales-invoice', 'Видаткова накладна'],
] as const;

// In Ukrainian: the order's own documents, each opened in a new tab to print. A new order has none
// until it is saved, which only `placeOrder` does.
const OrderDocuments = () => {
  const { id } = useDocumentInfo();
  const { config } = useConfig();
  if (!id) return null;
  return (
    <div className="field-type">
      <h4>Документи</h4>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
        {documents.map(([kind, label]) => (
          <li key={kind}>
            <a
              href={`${config.serverURL}${config.routes.api}/orders/${id}/document/${kind}`}
              target="_blank"
              rel="noopener"
            >
              {label}
            </a>
          </li>
        ))}
      </ul>
    </div>
  );
};

export default OrderDocuments;
