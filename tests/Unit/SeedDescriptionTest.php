<?php

namespace Tests\Unit;

use Database\Seeders\CatalogSeeder;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

/** Grammar of the generated demo descriptions ("an action…", "a racing…", "an RPG…"). */
class SeedDescriptionTest extends TestCase
{
    /** @return array<string, array{list<string>, string}> */
    public static function cases(): array
    {
        return [
            'vowel' => [['Action', 'RPG', 'Open World'], 'Elden Ring is an action, RPG and open world game by FromSoftware.'],
            'consonant' => [['Racing'], 'Elden Ring is a racing game by FromSoftware.'],
            'acronym with vowel sound' => [['RPG', 'Open World'], 'Elden Ring is an RPG and open world game by FromSoftware.'],
            'two words' => [['Survival Horror', 'Action'], 'Elden Ring is a survival horror and action game by FromSoftware.'],
            'indie' => [['Indie'], 'Elden Ring is an indie game by FromSoftware.'],
        ];
    }

    #[DataProvider('cases')]
    public function test_descriptions_use_the_right_article_and_list(array $genres, string $expectedStart): void
    {
        $this->assertStringStartsWith($expectedStart, CatalogSeeder::description('Elden Ring', $genres, 'FromSoftware'));
    }

    public function test_every_demo_product_reads_correctly(): void
    {
        $data = require __DIR__.'/../../database/seeders/data/catalog.php';
        $names = array_column($data['genres'], 'name', 'slug');

        foreach ($data['products'] as $row) {
            $text = CatalogSeeder::description($row[0], array_map(fn ($slug) => $names[$slug], $row[3]), $row[5]);
            $this->assertDoesNotMatchRegularExpression('/\ba [aeiou]/i', $text, $text);
            $this->assertDoesNotMatchRegularExpression('/\ban [bcdfgjkpqtvwyz]/', $text, $text);
            $this->assertStringNotContainsString(' rpg', $text, $text);
        }
    }
}
