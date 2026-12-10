import unittest

from app.config import normalize_database_url, parse_origins


class ProductionConfigTest(unittest.TestCase):
    def test_normalizes_legacy_postgres_url(self):
        self.assertEqual(
            normalize_database_url(
                'postgres://user:password@host.example/database'
            ),
            'postgresql://user:password@host.example/database',
        )

    def test_preserves_current_postgresql_url(self):
        url = 'postgresql://user:password@host.example/database'
        self.assertEqual(normalize_database_url(url), url)

    def test_parses_cors_origins_from_environment_value(self):
        self.assertEqual(
            parse_origins(
                'https://grumpis.example, https://admin.grumpis.example,,'
            ),
            [
                'https://grumpis.example',
                'https://admin.grumpis.example',
            ],
        )


if __name__ == '__main__':
    unittest.main()
