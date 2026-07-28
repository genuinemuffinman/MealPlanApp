package com.genuinemuffinman.mealapp.data.local

import com.google.common.truth.Truth.assertThat
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.junit.Before
import org.junit.Test

class RecipeDaoTest {
    private lateinit var db: MealAppDatabase
    private lateinit var dao: RecipeDao

    @Before
    fun setup() {
        db = Room.inMemoryDatabaseBuilder(
            androidx.test.core.app.ApplicationProvider.getApplicationContext(),
            MealAppDatabase::class.java
        ).build()
        dao = db.recipeDao()
    }

    @Test
    fun insertThenGetById() = runBlocking {
        val recipe = Recipe(
            title = "Test",
            instructionsJson = "[\"Step 1\"]",
            prepTime = 10,
            cookTime = 20,
            servings = 4,
            dietaryTagsJson = "[\"vegetarian\"]",
            createdAt = System.currentTimeMillis(),
            updatedAt = System.currentTimeMillis()
        )
        val id = dao.insert(recipe)
        val fetched = dao.getById(id)
        assertThat(fetched).isNotNull()
        assertThat(fetched!!.title).isEqualTo("Test")
    }

    @Test
    fun updateReflects() = runBlocking {
        val id = dao.insert(
            Recipe(
                title = "Old",
                instructionsJson = "[]",
                prepTime = null,
                cookTime = null,
                servings = null,
                dietaryTagsJson = null,
                createdAt = System.currentTimeMillis(),
                updatedAt = System.currentTimeMillis()
            )
        )
        dao.update(Recipe(
            id = id,
            title = "New",
            instructionsJson = "[]",
            prepTime = null,
            cookTime = null,
            servings = null,
            dietaryTagsJson = null,
            createdAt = System.currentTimeMillis(),
            updatedAt = System.currentTimeMillis()
        ))
        assertThat(dao.getById(id)!!.title).isEqualTo("New")
    }

    @Test
    fun deleteRemoves() = runBlocking {
        val id = dao.insert(
            Recipe(
                title = "Gone",
                instructionsJson = "[]",
                prepTime = null,
                cookTime = null,
                servings = null,
                dietaryTagsJson = null,
                createdAt = System.currentTimeMillis(),
                updatedAt = System.currentTimeMillis()
            )
        )
        dao.delete(dao.getById(id)!!)
        assertThat(dao.getById(id)).isNull()
    }

    @Test
    fun searchMatchesTitle() = runBlocking {
        val now = System.currentTimeMillis()
        dao.insert(Recipe("Spicy Curry", "[]", 10, 20, 4, null, now, now))
        dao.insert(Recipe("Mild Soup", "[]", 5, 15, 2, null, now, now))
        val results = dao.search("Spicy").first()
        assertThat(results).hasSize(1)
        assertThat(results.first().title).isEqualTo("Spicy Curry")
    }
}
