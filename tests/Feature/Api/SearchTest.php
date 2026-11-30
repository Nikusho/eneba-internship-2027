<?php

namespace Tests\Feature\Api;

use Illuminate\Foundation\Testing\RefreshDatabase;
use PHPUnit\Framework\Attributes\DataProvider;
use Tests\TestCase;

/**
 * Search on the seeded demo catalog: partial names, misspellings, accents, and search
 * combined with filters and sorting. Thresholds are explained in ProductCatalog::FUZZY_THRESHOLD.
 */
class SearchTest extends TestCase
{
    use RefreshDatabase;

    /** @return array<string, array{string, string}> query => expected top result */
    public static function queries(): array
    {
        return [
            // Partial names
            'partial word' => ['witch', 'The Witcher 3: Wild Hunt'],
            'first word only' => ['elden', 'Elden Ring'],
            'later word' => ['ragnar', 'God of War Ragnarök'],
            'two partial words' => ['witcher wild', 'The Witcher 3: Wild Hunt'],
            // Misspellings
            'missing letter' => ['cyberpnk', 'Cyberpunk 2077'],
            'swapped letters' => ['elden rign', 'Elden Ring'],
            'swapped letters 2' => ['hollow kinght', 'Hollow Knight'],
            'missing letter 2' => ['starfeld', 'Starfield'],
            'double letter dropped' => ['assasins creed', "Assassin's Creed Mirage"],
            'spelling variant' => ['civilisation', "Sid Meier's Civilization VI"],
            'missing vowel' => ['resident evl', 'Resident Evil 4'],
            'no hyphen' => ['spiderman', "Marvel's Spider-Man 2"],
            // Accents and case
            'no accent' => ['pokemon scarlet', 'Pokémon Scarlet'],
            'accent typed' => ['Pokémon Violet', 'Pokémon Violet'],
            'upper case with accent' => ['POKÉMON SCARLET', 'Pokémon Scarlet'],
            'accent in title only' => ['ragnarok', 'God of War Ragnarök'],
            'macron in title' => ['okami', 'Ōkami HD'],
            'punctuation ignored' => ["baldur's gate", "Baldur's Gate 3"],
        ];
    }

    #[DataProvider('queries')]
    public function test_search_finds_the_expected_game_first(string $query, string $expectedTitle): void
    {
        $listing = $this->getJson('/api/products?'.http_build_query(['q' => $query]))->assertOk()->json('data.0.title');
        $suggestion = $this->getJson('/api/search/suggest?'.http_build_query(['q' => $query]))->assertOk()->json('data.0.title');

        $this->assertSame($expectedTitle, $listing, "Listing search for '{$query}'");
        $this->assertSame($expectedTitle, $suggestion, "Suggestion for '{$query}'");
    }

    public function test_similar_but_unrelated_titles_are_not_matched(): void
    {
        // Measured near misses: "mario" vs "Marvel's Spider-Man 2" and "forza horizn" vs
        // "Horizon Forbidden West" both score 0.50, below the 0.55 threshold.
        $this->assertSearchReturnsOnly('mario', ['Mario Kart 8 Deluxe', 'Super Mario Bros. Wonder']);
        $this->assertSearchReturnsOnly('forza horizn', ['Forza Horizon 5']);
        $this->assertSearchReturnsOnly('witch', ['The Witcher 3: Wild Hunt', 'The Witcher 3: Wild Hunt – Complete Edition']);
        $this->assertSearchReturnsOnly('hades', ['Hades']); // not "Halo Infinite"
    }

    public function test_relevance_ranks_title_prefix_above_word_prefix(): void
    {
        $titles = $this->getJson('/api/products?q=the')->json('data.*.title');

        // "The Witcher…" and "The Legend of Zelda…" start with "the"; others only contain it later, if at all.
        $this->assertStringStartsWith('The ', $titles[0]);
    }

    public function test_search_combines_with_filters_and_sorting(): void
    {
        $data = $this->getJson('/api/products?q=elden+rign&platform[]=playstation')->assertOk()->json('data');
        $this->assertSame(['elden-ring-playstation-eu'], array_column($data, 'slug'));

        $data = $this->getJson('/api/products?q=cyberpunk&sort=price_desc')->assertOk()->json('data');
        $this->assertCount(2, $data);
        $prices = array_column($data, 'lowest_price_cents');
        $this->assertGreaterThanOrEqual($prices[1], $prices[0]);

        $data = $this->getJson('/api/products?q=pokemon&in_stock=1&per_page=1')->assertOk()->json();
        $this->assertSame(2, $data['meta']['total']);
        $this->assertCount(1, $data['data']);
    }

    public function test_no_results_returns_an_empty_page(): void
    {
        $this->getJson('/api/products?q=qqqzzzxxx')->assertOk()->assertJsonPath('meta.total', 0)->assertJsonCount(0, 'data');
        $this->getJson('/api/search/suggest?q=qqqzzzxxx')->assertOk()->assertJsonCount(0, 'data');
    }

    public function test_suggestions_are_limited_validated_and_rate_limited(): void
    {
        $this->getJson('/api/search/suggest?q=e')->assertStatus(422)->assertJsonPath('code', 'validation_failed');
        $this->getJson('/api/search/suggest')->assertStatus(422);

        $response = $this->getJson('/api/search/suggest?q=the')->assertOk()->assertHeader('X-RateLimit-Limit', '60');
        $this->assertLessThanOrEqual(8, count($response->json('data')));
    }

    /** @param list<string> $titles */
    private function assertSearchReturnsOnly(string $query, array $titles): void
    {
        $found = $this->getJson('/api/products?per_page=48&'.http_build_query(['q' => $query]))->json('data.*.title');

        $this->assertEqualsCanonicalizing($titles, $found, "Results for '{$query}'");
    }
}
