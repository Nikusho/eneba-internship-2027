import { Route, Routes } from 'react-router';
import { ScaffoldStatusPage } from '@/pages/ScaffoldStatusPage';
import { NotFoundPage } from '@/pages/NotFoundPage';

export function App() {
    return (
        <Routes>
            <Route path="/" element={<ScaffoldStatusPage />} />
            <Route path="*" element={<NotFoundPage />} />
        </Routes>
    );
}
